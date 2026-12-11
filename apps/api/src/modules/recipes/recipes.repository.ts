import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BusinessType,
  InventoryValuationMethod,
  InventoryItemType,
  ProductStockMode,
  RecipePublicationStatus,
  MovingAverageScope,
} from '@prisma/client';
import { Prisma } from '@prisma/client';
import { BaseRepository } from '../../core/database/repositories/base.repository';
import { PrismaService } from '../../core/database/prisma.service';
import { RecipeAggregate } from './domain/recipe.aggregate';
import { ListRecipesQueryDto } from './dto/list-recipes-query.dto';
import { resolveUnitConversionFactor } from '../inventory/unit-conversion';

export type RecipeWithItems = Prisma.RecipeGetPayload<{
  include: {
    Product: true;
    RecipeItem: {
      include: {
        InventoryItem: true;
      };
    };
  };
}>;

@Injectable()
export class RecipesRepository extends BaseRepository {
  constructor(protected readonly prisma: PrismaService) {
    super(prisma);
  }

  async createRecipe(data: {
    tenantId: string;
    userId: string;
    productId: string;
    items: { inventoryItemId: string; quantity: number; unit?: string }[];
  }) {
    const aggregate = RecipeAggregate.create({
      id: `RC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: data.tenantId,
      productId: data.productId,
      items: data.items,
      createdAt: new Date(),
    });

    const persisted = await this.prisma.$transaction(async (tx) => {
      await this.assertCafeTenant(tx, aggregate.tenantId);
      const [lockedProduct] = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "Product"
        WHERE "id" = ${aggregate.productId}
          AND "tenantId" = ${aggregate.tenantId}
          AND "isActive" = true
        FOR UPDATE
      `;
      if (!lockedProduct) throw new BadRequestException('Product not found');

      const product = await tx.product.findFirst({
        where: {
          id: aggregate.productId,
          tenantId: aggregate.tenantId,
          isActive: true,
        },
      });
      if (!product) throw new BadRequestException('Product not found');

      const recipeItems = await this.validateRecipeItems(
        tx,
        aggregate.tenantId,
        aggregate.items,
      );
      await tx.product.update({
        where: { id: aggregate.productId },
        data: { stockMode: ProductStockMode.RECIPE },
      });

      const recipe = await tx.recipe.create({
        data: {
          tenantId: aggregate.tenantId,
          productId: aggregate.productId,
          RecipeItem: {
            create: recipeItems,
          },
        },
        include: {
          Product: true,
          RecipeItem: {
            include: {
              InventoryItem: true,
            },
          },
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId: data.tenantId,
          userId: data.userId,
          entity: 'Recipe',
          entityId: recipe.id,
          action: 'RECIPE_CREATED',
          metadata: {
            productId: recipe.productId,
            revision: recipe.revision,
            ingredientCount: aggregate.items.length,
          },
        },
      });
      return recipe;
    });

    return persisted;
  }

  async updateRecipe(data: {
    tenantId: string;
    userId: string;
    productId: string;
    expectedRevision: number;
    items: { inventoryItemId: string; quantity: number; unit?: string }[];
  }) {
    const aggregate = RecipeAggregate.create({
      id: `RC-${Date.now()}`,
      tenantId: data.tenantId,
      productId: data.productId,
      items: data.items,
      createdAt: new Date(),
    });

    return this.prisma.$transaction(
      async (tx) => {
        await this.assertCafeTenant(tx, data.tenantId);
        const [recipe] = await tx.$queryRaw<
          Array<{ id: string; revision: number; isActive: boolean }>
        >`
          SELECT "id", "revision", "isActive"
          FROM "Recipe"
          WHERE "productId" = ${data.productId}
            AND "tenantId" = ${data.tenantId}
          FOR UPDATE
        `;
        if (!recipe) throw new NotFoundException('Recipe not found');
        if (!recipe.isActive) {
          throw new ConflictException(
            'Archived recipes must be restored first',
          );
        }
        if (recipe.revision !== data.expectedRevision) {
          throw new ConflictException(
            'Recipe changed since it was loaded; reload before saving',
          );
        }

        const product = await tx.product.findFirst({
          where: {
            id: data.productId,
            tenantId: data.tenantId,
            isActive: true,
          },
          select: { id: true },
        });
        if (!product) throw new BadRequestException('Product not found');

        const recipeItems = await this.validateRecipeItems(
          tx,
          data.tenantId,
          aggregate.items,
        );

        await tx.recipe.update({
          where: { id: recipe.id },
          data: {
            revision: { increment: 1 },
            publicationStatus: RecipePublicationStatus.DRAFT,
          },
        });
        await tx.recipeItem.deleteMany({ where: { recipeId: recipe.id } });
        await tx.recipeItem.createMany({
          data: recipeItems.map((item) => ({
            ...item,
            recipeId: recipe.id,
          })),
        });
        await tx.auditLog.create({
          data: {
            tenantId: data.tenantId,
            userId: data.userId,
            entity: 'Recipe',
            entityId: recipe.id,
            action: 'RECIPE_UPDATED',
            metadata: {
              productId: data.productId,
              previousRevision: recipe.revision,
              revision: recipe.revision + 1,
              ingredientCount: aggregate.items.length,
            },
          },
        });
        return tx.recipe.findFirstOrThrow({
          where: { id: recipe.id, tenantId: data.tenantId },
          include: {
            Product: true,
            RecipeItem: { include: { InventoryItem: true } },
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async duplicateRecipe(data: {
    tenantId: string;
    userId: string;
    productId: string;
    targetProductId: string;
  }) {
    return this.prisma.$transaction(
      async (tx) => {
        await this.assertCafeTenant(tx, data.tenantId);
        const [sourceRow] = await tx.$queryRaw<
          Array<{ id: string; isActive: boolean }>
        >`
          SELECT "id", "isActive"
          FROM "Recipe"
          WHERE "productId" = ${data.productId}
            AND "tenantId" = ${data.tenantId}
          FOR UPDATE
        `;
        if (!sourceRow) throw new NotFoundException('Recipe not found');
        if (!sourceRow.isActive) {
          throw new ConflictException('Archived recipes cannot be duplicated');
        }

        const [targetProduct] = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Product"
          WHERE "id" = ${data.targetProductId}
            AND "tenantId" = ${data.tenantId}
            AND "isActive" = true
          FOR UPDATE
        `;
        if (!targetProduct) {
          throw new NotFoundException('Target product not found');
        }
        const existingTargetRecipe = await tx.recipe.findFirst({
          where: {
            productId: data.targetProductId,
            tenantId: data.tenantId,
          },
          select: { id: true },
        });
        if (existingTargetRecipe) {
          throw new ConflictException(
            'Target product already has a recipe; existing recipes are never overwritten',
          );
        }

        const source = await tx.recipe.findFirst({
          where: {
            id: sourceRow.id,
            tenantId: data.tenantId,
            isActive: true,
          },
          include: { RecipeItem: true },
        });
        if (!source || source.RecipeItem.length === 0) {
          throw new ConflictException('Recipe has no composition to duplicate');
        }
        const items = await this.validateRecipeItems(
          tx,
          data.tenantId,
          source.RecipeItem.map((item) => ({
            inventoryItemId: item.inventoryItemId,
            quantity: item.quantity,
            unit: item.unit ?? undefined,
          })),
        );
        await tx.product.update({
          where: { id: data.targetProductId },
          data: { stockMode: ProductStockMode.RECIPE },
        });
        const duplicate = await tx.recipe.create({
          data: {
            tenantId: data.tenantId,
            productId: data.targetProductId,
            RecipeItem: { create: items },
          },
          include: {
            Product: true,
            RecipeItem: { include: { InventoryItem: true } },
          },
        });
        await tx.auditLog.create({
          data: {
            tenantId: data.tenantId,
            userId: data.userId,
            entity: 'Recipe',
            entityId: duplicate.id,
            action: 'RECIPE_DUPLICATED',
            metadata: {
              sourceProductId: data.productId,
              targetProductId: data.targetProductId,
              sourceRevision: source.revision,
              revision: duplicate.revision,
              ingredientCount: items.length,
            },
          },
        });
        return duplicate;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async setPublicationStatus(data: {
    tenantId: string;
    userId: string;
    productId: string;
    expectedRevision: number;
    publicationStatus: RecipePublicationStatus;
  }) {
    return this.prisma.$transaction(
      async (tx) => {
        await this.assertCafeTenant(tx, data.tenantId);
        const [recipe] = await tx.$queryRaw<
          Array<{
            id: string;
            revision: number;
            isActive: boolean;
            publicationStatus: RecipePublicationStatus;
          }>
        >`
          SELECT "id", "revision", "isActive", "publicationStatus"
          FROM "Recipe"
          WHERE "productId" = ${data.productId}
            AND "tenantId" = ${data.tenantId}
          FOR UPDATE
        `;
        if (!recipe) throw new NotFoundException('Recipe not found');
        if (!recipe.isActive) {
          throw new ConflictException('Archived recipes cannot be published');
        }
        if (recipe.revision !== data.expectedRevision) {
          throw new ConflictException(
            'Recipe changed since it was loaded; reload before publishing',
          );
        }
        if (recipe.publicationStatus === data.publicationStatus) {
          throw new ConflictException(
            `Recipe is already ${data.publicationStatus.toLowerCase()}`,
          );
        }

        if (data.publicationStatus === RecipePublicationStatus.PUBLISHED) {
          const current = await tx.recipe.findFirst({
            where: { id: recipe.id, tenantId: data.tenantId },
            include: {
              Product: { select: { id: true, isActive: true } },
              RecipeItem: {
                include: {
                  InventoryItem: {
                    select: {
                      id: true,
                      tenantId: true,
                      type: true,
                      isActive: true,
                      unit: true,
                    },
                  },
                },
              },
            },
          });
          if (!current?.Product.isActive || current.RecipeItem.length === 0) {
            throw new ConflictException(
              'Only recipes for active products with a non-empty composition can be published',
            );
          }
          await this.validateRecipeItems(
            tx,
            data.tenantId,
            current.RecipeItem.map((item) => ({
              inventoryItemId: item.inventoryItemId,
              quantity: item.quantity,
              unit: item.unit ?? undefined,
            })),
          );
        }

        const updated = await tx.recipe.update({
          where: { id: recipe.id },
          data: {
            publicationStatus: data.publicationStatus,
            revision: { increment: 1 },
          },
          include: {
            Product: true,
            RecipeItem: { include: { InventoryItem: true } },
          },
        });
        await tx.auditLog.create({
          data: {
            tenantId: data.tenantId,
            userId: data.userId,
            entity: 'Recipe',
            entityId: recipe.id,
            action:
              data.publicationStatus === RecipePublicationStatus.PUBLISHED
                ? 'RECIPE_PUBLISHED'
                : 'RECIPE_UNPUBLISHED',
            metadata: {
              productId: data.productId,
              previousRevision: recipe.revision,
              revision: updated.revision,
            },
          },
        });
        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async estimateCost(tenantId: string, productId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        await this.assertCafeTenant(tx, tenantId);
        const recipe = await tx.recipe.findFirst({
          where: {
            productId,
            tenantId,
            Product: { is: { tenantId } },
          },
          include: {
            RecipeItem: {
              include: {
                InventoryItem: {
                  select: {
                    id: true,
                    name: true,
                    unit: true,
                    valuationMethod: true,
                    movingAverageScope: true,
                    standardCost: true,
                    averageUnitCost: true,
                  },
                },
              },
            },
          },
        });
        if (!recipe) throw new NotFoundException('Recipe not found');
        const ingredientIds = [
          ...new Set(recipe.RecipeItem.map((item) => item.inventoryItemId)),
        ];
        const [tenant, tenantRules, itemRules, stocks, layers] =
          await Promise.all([
            tx.tenant.findUnique({
              where: { id: tenantId },
              select: { currencyCode: true },
            }),
            tx.tenantUnitConversion.findMany({
              where: { tenantId },
              select: { fromUnit: true, toUnit: true, factor: true },
            }),
            tx.inventoryUnitConversion.findMany({
              where: {
                tenantId,
                inventoryItemId: { in: ingredientIds },
              },
              select: {
                inventoryItemId: true,
                fromUnit: true,
                toUnit: true,
                factor: true,
              },
            }),
            tx.inventoryStock.findMany({
              where: {
                InventoryItem: { tenantId, id: { in: ingredientIds } },
              },
              select: {
                inventoryItemId: true,
                quantity: true,
                averageUnitCost: true,
              },
            }),
            tx.inventoryCostLayer.findMany({
              where: {
                tenantId,
                inventoryItemId: { in: ingredientIds },
                remainingQuantity: { gt: 0 },
              },
              orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
              select: {
                inventoryItemId: true,
                remainingQuantity: true,
                unitCost: true,
              },
            }),
          ]);

        const lines = recipe.RecipeItem.map((item) => {
          const ingredient = item.InventoryItem;
          const stockUnit = ingredient.unit?.trim() ?? '';
          const recipeUnit = item.unit?.trim() || stockUnit;
          const factor = resolveUnitConversionFactor(recipeUnit, stockUnit, [
            ...tenantRules,
            ...itemRules.filter(
              (rule) => rule.inventoryItemId === ingredient.id,
            ),
          ]);
          const unitCost = this.resolveInventoryValuationUnitCost(
            ingredient,
            stocks,
            layers,
          );
          const missingReason = !factor
            ? 'unit_conversion_unavailable'
            : unitCost === null
              ? 'inventory_valuation_unavailable'
              : null;
          const lineCost =
            missingReason === null
              ? new Prisma.Decimal(item.quantity)
                  .mul(factor!)
                  .mul(unitCost!)
                  .toNumber()
              : null;
          return {
            inventoryItemId: ingredient.id,
            ingredientName: ingredient.name,
            quantity: item.quantity,
            recipeUnit,
            inventoryUnit: stockUnit,
            unitCost,
            lineCost,
            missingReason,
          };
        });
        const complete =
          lines.length > 0 && lines.every((line) => line.lineCost !== null);
        const total = complete
          ? lines.reduce((sum, line) => sum + (line.lineCost ?? 0), 0)
          : null;
        return {
          productId,
          recipeId: recipe.id,
          revision: recipe.revision,
          basis: 'INVENTORY_VALUATION' as const,
          currencyCode: tenant?.currencyCode ?? null,
          isEstimate: true,
          totalCost: total,
          status: complete ? 'COMPLETE' : 'INCOMPLETE',
          lines,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private resolveInventoryValuationUnitCost(
    ingredient: {
      id: string;
      valuationMethod: InventoryValuationMethod | null;
      movingAverageScope: MovingAverageScope | null;
      standardCost: Prisma.Decimal | null;
      averageUnitCost: Prisma.Decimal | null;
    },
    stocks: Array<{
      inventoryItemId: string;
      quantity: number;
      averageUnitCost: Prisma.Decimal | null;
    }>,
    layers: Array<{
      inventoryItemId: string;
      remainingQuantity: Prisma.Decimal;
      unitCost: Prisma.Decimal;
    }>,
  ) {
    if (ingredient.valuationMethod === InventoryValuationMethod.STANDARD_COST) {
      return ingredient.standardCost?.toNumber() ?? null;
    }
    if (
      ingredient.valuationMethod ===
      InventoryValuationMethod.MOVING_WEIGHTED_AVERAGE
    ) {
      if (ingredient.movingAverageScope === MovingAverageScope.PER_ITEM) {
        return ingredient.averageUnitCost?.toNumber() ?? null;
      }
      const itemStocks = stocks.filter(
        (stock) =>
          stock.inventoryItemId === ingredient.id && stock.quantity > 0,
      );
      if (
        itemStocks.length === 0 ||
        itemStocks.some((stock) => stock.averageUnitCost === null)
      ) {
        return null;
      }
      const quantity = itemStocks.reduce(
        (sum, stock) => sum + stock.quantity,
        0,
      );
      const value = itemStocks.reduce(
        (sum, stock) =>
          sum + stock.quantity * (stock.averageUnitCost?.toNumber() ?? 0),
        0,
      );
      return quantity > 0 ? value / quantity : null;
    }
    if (ingredient.valuationMethod === InventoryValuationMethod.FIFO) {
      const itemLayers = layers.filter(
        (layer) => layer.inventoryItemId === ingredient.id,
      );
      const itemStocks = stocks.filter(
        (stock) => stock.inventoryItemId === ingredient.id,
      );
      const stockQuantity = itemStocks.reduce(
        (sum, stock) => sum + stock.quantity,
        0,
      );
      const layerQuantity = itemLayers.reduce(
        (sum, layer) => sum + layer.remainingQuantity.toNumber(),
        0,
      );
      if (
        stockQuantity <= 0 ||
        Math.abs(stockQuantity - layerQuantity) > 0.000001
      ) {
        return null;
      }
      const layerValue = itemLayers.reduce(
        (sum, layer) =>
          sum + layer.remainingQuantity.toNumber() * layer.unitCost.toNumber(),
        0,
      );
      return layerQuantity > 0 ? layerValue / layerQuantity : null;
    }
    return null;
  }

  async archiveRecipe(productId: string, tenantId: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.assertCafeTenant(tx, tenantId);
      const [recipe] = await tx.$queryRaw<
        Array<{ id: string; revision: number; isActive: boolean }>
      >`
        SELECT "id", "revision", "isActive"
        FROM "Recipe"
        WHERE "productId" = ${productId}
          AND "tenantId" = ${tenantId}
        FOR UPDATE
      `;
      if (!recipe) throw new NotFoundException('Recipe not found');
      if (!recipe.isActive) throw new ConflictException('Recipe is archived');
      await tx.recipe.update({
        where: { id: recipe.id },
        data: {
          isActive: false,
          archivedAt: new Date(),
          revision: { increment: 1 },
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          userId,
          entity: 'Recipe',
          entityId: recipe.id,
          action: 'RECIPE_ARCHIVED',
          metadata: { productId, previousRevision: recipe.revision },
        },
      });
    });
    return this.findByProduct(productId, tenantId);
  }

  async restoreRecipe(productId: string, tenantId: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.assertCafeTenant(tx, tenantId);
      const [recipe] = await tx.$queryRaw<
        Array<{ id: string; revision: number; isActive: boolean }>
      >`
        SELECT "id", "revision", "isActive"
        FROM "Recipe"
        WHERE "productId" = ${productId}
          AND "tenantId" = ${tenantId}
        FOR UPDATE
      `;
      if (!recipe) throw new NotFoundException('Recipe not found');
      if (recipe.isActive) throw new ConflictException('Recipe is active');
      await tx.recipe.update({
        where: { id: recipe.id },
        data: {
          isActive: true,
          archivedAt: null,
          revision: { increment: 1 },
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          userId,
          entity: 'Recipe',
          entityId: recipe.id,
          action: 'RECIPE_RESTORED',
          metadata: { productId, previousRevision: recipe.revision },
        },
      });
    });
    return this.findByProduct(productId, tenantId);
  }

  async findByProduct(productId: string, tenantId: string) {
    await this.assertCafeTenant(this.prisma, tenantId);
    return this.prisma.recipe.findFirst({
      where: { productId, tenantId, Product: { is: { tenantId } } },
      include: {
        Product: true,
        RecipeItem: {
          include: {
            InventoryItem: true,
          },
        },
      },
    }) as Promise<RecipeWithItems | null>;
  }

  async findAll(tenantId: string, query: ListRecipesQueryDto) {
    await this.assertCafeTenant(this.prisma, tenantId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();
    const sortOrder = query.sortOrder ?? (query.sortBy ? 'asc' : 'desc');
    const sortBy = query.sortBy ?? 'createdAt';
    if (query.ingredientId) {
      const ingredient = await this.prisma.inventoryItem.findFirst({
        where: {
          id: query.ingredientId,
          tenantId,
          type: {
            in: [InventoryItemType.INGREDIENT, InventoryItemType.SUPPLY],
          },
        },
        select: { id: true },
      });
      if (!ingredient) {
        throw new NotFoundException('Recipe inventory item not found');
      }
    }
    const where: Prisma.RecipeWhereInput = {
      tenantId,
      ...(query.status === 'ACTIVE'
        ? { isActive: true }
        : query.status === 'ARCHIVED'
          ? { isActive: false }
          : query.status === 'ALL' || query.includeArchived
            ? {}
            : { isActive: true }),
      ...(query.publicationStatus === 'DRAFT'
        ? { publicationStatus: RecipePublicationStatus.DRAFT }
        : query.publicationStatus === 'PUBLISHED'
          ? { publicationStatus: RecipePublicationStatus.PUBLISHED }
          : {}),
      ...(query.ingredientId
        ? {
            RecipeItem: {
              some: { inventoryItemId: query.ingredientId },
            },
          }
        : {}),
      Product: {
        is: {
          tenantId,
          ...(search
            ? {
                OR: [
                  { name: { contains: search, mode: 'insensitive' } },
                  { sku: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
      },
    };
    const [data, total] = await Promise.all([
      this.prisma.recipe.findMany({
        where,
        select: {
          id: true,
          tenantId: true,
          productId: true,
          createdAt: true,
          updatedAt: true,
          revision: true,
          publicationStatus: true,
          isActive: true,
          archivedAt: true,
          Product: {
            select: {
              id: true,
              name: true,
              sku: true,
              isActive: true,
            },
          },
          _count: { select: { RecipeItem: true } },
        },
        orderBy: [
          sortBy === 'productName'
            ? { Product: { name: sortOrder } }
            : sortBy === 'sku'
              ? { Product: { sku: sortOrder } }
              : sortBy === 'ingredientCount'
                ? { RecipeItem: { _count: sortOrder } }
                : { createdAt: sortOrder },
          { id: 'asc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.recipe.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findByInventoryItem(
    inventoryItemId: string,
    tenantId: string,
    query: ListRecipesQueryDto,
  ) {
    await this.assertCafeTenant(this.prisma, tenantId);
    const inventoryItem = await this.prisma.inventoryItem.findFirst({
      where: {
        id: inventoryItemId,
        tenantId,
        type: {
          in: [InventoryItemType.INGREDIENT, InventoryItemType.SUPPLY],
        },
      },
      select: { id: true },
    });
    if (!inventoryItem) {
      throw new NotFoundException('Recipe inventory item not found');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();
    const where: Prisma.RecipeItemWhereInput = {
      inventoryItemId,
      InventoryItem: {
        is: {
          tenantId,
          type: {
            in: [InventoryItemType.INGREDIENT, InventoryItemType.SUPPLY],
          },
        },
      },
      Recipe: {
        is: {
          tenantId,
          isActive: true,
          Product: {
            is: {
              tenantId,
              ...(search
                ? {
                    OR: [
                      { name: { contains: search, mode: 'insensitive' } },
                      { sku: { contains: search, mode: 'insensitive' } },
                    ],
                  }
                : {}),
            },
          },
        },
      },
    };
    const [data, total] = await Promise.all([
      this.prisma.recipeItem.findMany({
        where,
        select: {
          id: true,
          recipeId: true,
          inventoryItemId: true,
          quantity: true,
          Recipe: {
            select: {
              id: true,
              createdAt: true,
              Product: {
                select: { id: true, name: true, sku: true },
              },
            },
          },
        },
        orderBy: [
          { Recipe: { createdAt: 'desc' } },
          { recipeId: 'asc' },
          { id: 'asc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.recipeItem.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  private async assertCafeTenant(
    client: PrismaService | Prisma.TransactionClient,
    tenantId: string,
  ) {
    const tenant = await client.tenant.findUnique({
      where: { id: tenantId },
      select: { businessType: true },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');
    if (tenant.businessType !== BusinessType.CAFE) {
      throw new ForbiddenException(
        'Recipes are available to CAFE tenants only',
      );
    }
  }

  private async validateRecipeItems(
    tx: Prisma.TransactionClient,
    tenantId: string,
    items: { inventoryItemId: string; quantity: number; unit?: string }[],
  ) {
    const inventoryItems = await tx.inventoryItem.findMany({
      where: {
        id: { in: items.map((item) => item.inventoryItemId) },
        tenantId,
        type: {
          in: [InventoryItemType.INGREDIENT, InventoryItemType.SUPPLY],
        },
        isActive: true,
      },
      select: { id: true, unit: true },
    });
    if (inventoryItems.length !== items.length) {
      throw new BadRequestException(
        'Recipe items must be active ingredients or supplies owned by this tenant',
      );
    }

    const tenantRules = await tx.tenantUnitConversion.findMany({
      where: { tenantId },
      select: { fromUnit: true, toUnit: true, factor: true },
    });
    const itemRules = await tx.inventoryUnitConversion.findMany({
      where: {
        tenantId,
        inventoryItemId: { in: items.map((item) => item.inventoryItemId) },
      },
      select: {
        inventoryItemId: true,
        fromUnit: true,
        toUnit: true,
        factor: true,
      },
    });

    return items.map((item) => {
      const inventoryItem = inventoryItems.find(
        (candidate) => candidate.id === item.inventoryItemId,
      );
      if (!inventoryItem?.unit?.trim()) {
        throw new BadRequestException(
          `Recipe item ${item.inventoryItemId} must have a stock unit configured`,
        );
      }

      const unit = item.unit?.trim() || inventoryItem.unit.trim();
      const conversions = [
        ...tenantRules,
        ...itemRules.filter(
          (rule) => rule.inventoryItemId === item.inventoryItemId,
        ),
      ];
      const factor = resolveUnitConversionFactor(
        unit,
        inventoryItem.unit,
        conversions,
      );
      if (!factor) {
        throw new BadRequestException(
          `No valid unit conversion from ${unit} to ${inventoryItem.unit} for ingredient ${inventoryItem.id}`,
        );
      }

      return {
        inventoryItemId: item.inventoryItemId,
        quantity: item.quantity,
        unit,
      };
    });
  }
}
