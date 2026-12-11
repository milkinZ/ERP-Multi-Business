import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BusinessType, Prisma, ProductStockMode } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { BaseRepository } from '../../core/database/repositories/base.repository';
import { PrismaService } from '../../core/database/prisma.service';
import { ProductAggregate, ProductProps } from './domain/product.aggregate';
import { Money } from '../../core/domain/value-objects/money';

@Injectable()
export class ProductsRepository extends BaseRepository {
  constructor(protected readonly prisma: PrismaService) {
    super(prisma);
  }

  async createProduct(props: ProductProps) {
    const persisted = await this.prisma.product.create({
      data: {
        id: props.id,
        name: props.name,
        description: props.description ?? undefined,
        sku: props.sku ?? undefined,
        price: props.price.toNumber(),
        tenantId: props.tenantId,
        stockMode: props.inventoryItemId
          ? ProductStockMode.INVENTORY_ITEM
          : ProductStockMode.UNTRACKED,
        inventoryItemId: props.inventoryItemId ?? undefined,
        isActive: props.isActive,
        outletId: props.outletId ?? undefined,
      },
    });

    return ProductAggregate.create({
      ...props,
      createdAt: persisted.createdAt,
    });
  }

  // Create product from DTO-style data including optional inventory item creation
  async createFromDto(data: {
    tenantId: string;
    name: string;
    description?: string | null;
    sku?: string | null;
    kitchenCategory?: string | null;
    kitchenPrepTimeMinutes?: number | null;
    price: number;
    stockMode?: ProductStockMode;
    inventoryUnit?: string;
    outletId?: string | null;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.findUnique({
        where: { id: data.tenantId },
        select: { businessType: true },
      });
      if (!tenant) throw new NotFoundException('Tenant not found');
      if (data.outletId) {
        const outlet = await tx.outlet.findFirst({
          where: {
            id: data.outletId,
            tenantId: data.tenantId,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!outlet) {
          throw new BadRequestException('Outlet is not active in this tenant');
        }
      }

      const defaultStockMode =
        tenant.businessType === BusinessType.RETAIL
          ? ProductStockMode.INVENTORY_ITEM
          : tenant.businessType === BusinessType.CAFE
            ? ProductStockMode.RECIPE
            : ProductStockMode.UNTRACKED;
      const stockMode = data.stockMode ?? defaultStockMode;

      if (
        stockMode === ProductStockMode.RECIPE &&
        tenant.businessType !== BusinessType.CAFE
      ) {
        throw new BadRequestException(
          'Recipe stock mode is only available for cafe tenants',
        );
      }
      if (
        stockMode === ProductStockMode.INVENTORY_ITEM &&
        data.inventoryUnit !== undefined &&
        !data.inventoryUnit.trim()
      ) {
        throw new BadRequestException('Inventory unit must not be empty');
      }

      if (data.sku) {
        const existing = await tx.product.findFirst({
          where: { tenantId: data.tenantId, sku: data.sku },
        });

        if (existing) {
          throw new ConflictException('SKU already exists');
        }
      }

      let inventoryItemId: string | undefined = undefined;

      if (stockMode === ProductStockMode.INVENTORY_ITEM) {
        const inventoryItem = await tx.inventoryItem.create({
          data: {
            code: data.sku ?? `PRD-${randomUUID()}`,
            name: data.name,
            description: data.description ?? undefined,
            type: 'PRODUCT',
            tenantId: data.tenantId,
            unit: data.inventoryUnit?.trim() || 'PCS',
          },
        });

        inventoryItemId = inventoryItem.id;
      }

      const product = await tx.product.create({
        data: {
          name: data.name,
          description: data.description ?? undefined,
          sku: data.sku ?? undefined,
          kitchenCategory:
            data.kitchenCategory?.trim().toLocaleLowerCase('en-US') ?? null,
          kitchenPrepTimeMinutes: data.kitchenPrepTimeMinutes ?? null,
          price: data.price,
          tenantId: data.tenantId,
          ...(data.outletId ? { outletId: data.outletId } : {}),
          stockMode,
          inventoryItemId: inventoryItemId ?? undefined,
        },
        include: {
          InventoryItem: { select: { id: true, isActive: true, unit: true } },
          Recipe: {
            select: {
              id: true,
              isActive: true,
              publicationStatus: true,
              revision: true,
              _count: { select: { RecipeItem: true } },
            },
          },
        },
      });

      return product;
    });
  }

  async findAll(
    tenantId: string,
    query: {
      page?: number;
      limit?: number;
      search?: string;
      status?: 'ACTIVE' | 'INACTIVE' | 'ALL';
    },
    outletId?: string | null,
  ) {
    const outletFilter = outletId
      ? { OR: [{ outletId: null }, { outletId }] }
      : {};
    if (
      query.page === undefined &&
      query.limit === undefined &&
      !query.search &&
      query.status === undefined
    ) {
      return this.prisma.product.findMany({
        where: { tenantId, ...outletFilter },
        include: {
          InventoryItem: { select: { id: true, isActive: true, unit: true } },
          Recipe: {
            select: {
              id: true,
              isActive: true,
              publicationStatus: true,
              revision: true,
              _count: { select: { RecipeItem: true } },
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();
    const searchFilter = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' as const } },
            { sku: { contains: search, mode: 'insensitive' as const } },
            {
              description: {
                contains: search,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : undefined;
    const where: Prisma.ProductWhereInput = {
      tenantId,
      ...(query.status === 'ACTIVE'
        ? { isActive: true }
        : query.status === 'INACTIVE'
          ? { isActive: false }
          : {}),
      ...(outletId
        ? {
            AND: [
              { OR: [{ outletId: null }, { outletId }] },
              ...(searchFilter ? [searchFilter] : []),
            ],
          }
        : (searchFilter ?? {})),
    };
    const [data, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          InventoryItem: { select: { id: true, isActive: true, unit: true } },
          Recipe: {
            select: {
              id: true,
              isActive: true,
              publicationStatus: true,
              revision: true,
              _count: { select: { RecipeItem: true } },
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.product.count({ where }),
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

  async updateCatalogProduct(
    id: string,
    tenantId: string,
    data: {
      name?: string;
      description?: string | null;
      sku?: string | null;
      price?: number;
      kitchenCategory?: string | null;
      kitchenPrepTimeMinutes?: number | null;
      outletId?: string | null;
    },
    sessionOutletId?: string | null,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.product.findFirst({
        where: {
          id,
          tenantId,
          ...(sessionOutletId ? { outletId: sessionOutletId } : {}),
        },
        select: { id: true, inventoryItemId: true, outletId: true },
      });
      if (!existing) return null;
      if (data.outletId && data.outletId !== existing.outletId) {
        const outlet = await tx.outlet.findFirst({
          where: { id: data.outletId, tenantId, deletedAt: null },
          select: { id: true },
        });
        if (!outlet) {
          throw new BadRequestException('Outlet is not active in this tenant');
        }
      }

      if (data.sku) {
        const duplicate = await tx.product.findFirst({
          where: { tenantId, sku: data.sku, id: { not: id } },
          select: { id: true },
        });
        if (duplicate) throw new ConflictException('SKU already exists');
      }

      const updateData = {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
        ...(data.sku !== undefined ? { sku: data.sku } : {}),
        ...(data.price !== undefined ? { price: data.price } : {}),
        ...(data.kitchenCategory !== undefined
          ? { kitchenCategory: data.kitchenCategory }
          : {}),
        ...(data.kitchenPrepTimeMinutes !== undefined
          ? { kitchenPrepTimeMinutes: data.kitchenPrepTimeMinutes }
          : {}),
        ...(data.outletId !== undefined ? { outletId: data.outletId } : {}),
      };
      await tx.product.updateMany({
        where: {
          id,
          tenantId,
          ...(sessionOutletId ? { outletId: sessionOutletId } : {}),
        },
        data: updateData,
      });

      if (existing.inventoryItemId) {
        await tx.inventoryItem.update({
          where: { id: existing.inventoryItemId },
          data: {
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.description !== undefined
              ? { description: data.description }
              : {}),
            ...(data.sku ? { code: data.sku } : {}),
          },
        });
      }

      return tx.product.findFirst({
        where: {
          id,
          tenantId,
          ...(sessionOutletId ? { outletId: sessionOutletId } : {}),
        },
        include: {
          InventoryItem: { select: { id: true, isActive: true, unit: true } },
          Recipe: {
            select: {
              id: true,
              isActive: true,
              publicationStatus: true,
              revision: true,
              _count: { select: { RecipeItem: true } },
            },
          },
        },
      });
    });
  }

  async deactivate(id: string, tenantId: string, outletId?: string | null) {
    const result = await this.prisma.product.updateMany({
      where: {
        id,
        tenantId,
        isActive: true,
        ...(outletId ? { outletId } : {}),
      },
      data: { isActive: false },
    });
    if (result.count !== 1) return null;
    return { id, isActive: false };
  }

  async getStockConfiguration(tenantId: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: { businessType: true },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');

    return {
      businessType: tenant.businessType,
      defaultStockMode:
        tenant.businessType === BusinessType.RETAIL
          ? ProductStockMode.INVENTORY_ITEM
          : tenant.businessType === BusinessType.CAFE
            ? ProductStockMode.RECIPE
            : ProductStockMode.UNTRACKED,
    };
  }

  async findOne(id: string, tenantId: string) {
    const persisted = await this.prisma.product.findFirst({
      where: {
        id,
        tenantId,
      },
    });

    if (!persisted) {
      return null;
    }

    return ProductAggregate.create({
      id: persisted.id,
      tenantId: persisted.tenantId,
      name: persisted.name,
      description: persisted.description,
      sku: persisted.sku,
      price: Money.fromInteger(persisted.price),
      inventoryItemId: persisted.inventoryItemId,
      isActive: persisted.isActive,
      outletId: persisted.outletId,
      createdAt: persisted.createdAt,
    });
  }

  findProductDetail(id: string, tenantId: string, outletId?: string | null) {
    return this.prisma.product.findFirst({
      where: {
        id,
        tenantId,
        ...(outletId ? { OR: [{ outletId: null }, { outletId }] } : {}),
      },
      include: {
        Tenant: { select: { currencyCode: true } },
        InventoryItem: {
          select: {
            id: true,
            code: true,
            name: true,
            description: true,
            type: true,
            isActive: true,
            unit: true,
          },
        },
        Recipe: {
          select: {
            id: true,
            isActive: true,
            publicationStatus: true,
            revision: true,
            createdAt: true,
            updatedAt: true,
            _count: { select: { RecipeItem: true } },
            RecipeItem: {
              orderBy: [{ InventoryItem: { name: 'asc' } }, { id: 'asc' }],
              select: {
                id: true,
                quantity: true,
                unit: true,
                InventoryItem: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                    unit: true,
                    isActive: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  async updateProduct(
    id: string,
    tenantId: string,
    data: Partial<ProductProps>,
  ) {
    const persisted = await this.prisma.product.updateMany({
      where: { id, tenantId },
      data: {
        name: data.name,
        description:
          data.description === null ? null : (data.description ?? undefined),
        sku: data.sku === null ? null : (data.sku ?? undefined),
        price: data.price?.toNumber(),
        inventoryItemId:
          data.inventoryItemId === null
            ? null
            : (data.inventoryItemId ?? undefined),
        isActive: data.isActive,
        outletId: data.outletId === null ? null : (data.outletId ?? undefined),
      },
    });

    if (persisted.count !== 1) {
      return null;
    }

    return this.findOne(id, tenantId);
  }

  async updateKitchenSettings(
    id: string,
    tenantId: string,
    data: {
      kitchenCategory?: string | null;
      kitchenPrepTimeMinutes?: number | null;
    },
    outletId?: string | null,
  ) {
    const updated = await this.prisma.product.updateMany({
      where: {
        id,
        tenantId,
        ...(outletId ? { outletId } : {}),
      },
      data: {
        ...(data.kitchenCategory !== undefined
          ? {
              kitchenCategory:
                data.kitchenCategory?.trim().toLocaleLowerCase('en-US') ?? null,
            }
          : {}),
        ...(data.kitchenPrepTimeMinutes !== undefined
          ? { kitchenPrepTimeMinutes: data.kitchenPrepTimeMinutes }
          : {}),
      },
    });

    if (updated.count !== 1) return null;
    return this.prisma.product.findFirst({
      where: { id, tenantId, ...(outletId ? { outletId } : {}) },
    });
  }
}
