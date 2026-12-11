import { ConflictException } from '@nestjs/common';
import { RecipesRepository } from './recipes.repository';

const decimal = (value: number) => ({ toNumber: () => value });

function createCostRepository(options: {
  ingredient: Record<string, unknown>;
  stocks?: Array<Record<string, unknown>>;
  layers?: Array<Record<string, unknown>>;
}) {
  const tx = {
    tenant: {
      findUnique: jest.fn().mockResolvedValue({
        businessType: 'CAFE',
        currencyCode: 'USD',
      }),
    },
    recipe: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'recipe-a',
        revision: 3,
        RecipeItem: [
          {
            inventoryItemId: 'item-a',
            quantity: 2,
            unit: 'g',
            InventoryItem: {
              id: 'item-a',
              name: 'Coffee',
              unit: 'g',
              ...options.ingredient,
            },
          },
        ],
      }),
    },
    tenantUnitConversion: { findMany: jest.fn().mockResolvedValue([]) },
    inventoryUnitConversion: { findMany: jest.fn().mockResolvedValue([]) },
    inventoryStock: {
      findMany: jest.fn().mockResolvedValue(options.stocks ?? []),
    },
    inventoryCostLayer: {
      findMany: jest.fn().mockResolvedValue(options.layers ?? []),
    },
  };
  const prisma = {
    $transaction: jest.fn((callback: (client: unknown) => unknown) =>
      Promise.resolve(callback(tx)),
    ),
  };

  return { repository: new RecipesRepository(prisma as never), tx };
}

describe('RecipesRepository recipe workflows', () => {
  it('refuses to duplicate over a target product that already has a recipe', async () => {
    const rawQuery = jest
      .fn()
      .mockResolvedValueOnce([{ id: 'source-recipe', isActive: true }])
      .mockResolvedValueOnce([{ id: 'target-product' }]);
    const create = jest.fn();
    const tx = {
      $queryRaw: rawQuery,
      tenant: {
        findUnique: jest.fn().mockResolvedValue({ businessType: 'CAFE' }),
      },
      recipe: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 'existing-target-recipe' }),
        create,
      },
    };
    const repository = new RecipesRepository({
      $transaction: jest.fn((callback: (client: unknown) => unknown) =>
        Promise.resolve(callback(tx)),
      ),
    } as never);

    await expect(
      repository.duplicateRecipe({
        tenantId: 'tenant-a',
        userId: 'user-a',
        productId: 'source-product',
        targetProductId: 'target-product',
      }),
    ).rejects.toThrow(
      new ConflictException(
        'Target product already has a recipe; existing recipes are never overwritten',
      ),
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('does not publish a recipe with an empty composition', async () => {
    const update = jest.fn();
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([
        {
          id: 'recipe-a',
          revision: 2,
          isActive: true,
          publicationStatus: 'DRAFT',
        },
      ]),
      tenant: {
        findUnique: jest.fn().mockResolvedValue({ businessType: 'CAFE' }),
      },
      recipe: {
        findFirst: jest.fn().mockResolvedValue({
          Product: { isActive: true },
          RecipeItem: [],
        }),
        update,
      },
    };
    const repository = new RecipesRepository({
      $transaction: jest.fn((callback: (client: unknown) => unknown) =>
        Promise.resolve(callback(tx)),
      ),
    } as never);

    await expect(
      repository.setPublicationStatus({
        tenantId: 'tenant-a',
        userId: 'user-a',
        productId: 'product-a',
        expectedRevision: 2,
        publicationStatus: 'PUBLISHED',
      }),
    ).rejects.toThrow(
      'Only recipes for active products with a non-empty composition can be published',
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('uses the item configured standard-cost valuation method', async () => {
    const { repository } = createCostRepository({
      ingredient: {
        valuationMethod: 'STANDARD_COST',
        movingAverageScope: null,
        standardCost: decimal(1.75),
        averageUnitCost: null,
      },
    });

    await expect(
      repository.estimateCost('tenant-a', 'product-a'),
    ).resolves.toMatchObject({
      basis: 'INVENTORY_VALUATION',
      currencyCode: 'USD',
      totalCost: 3.5,
      status: 'COMPLETE',
    });
  });

  it('estimates FIFO inventory valuation using remaining layer value', async () => {
    const { repository } = createCostRepository({
      ingredient: {
        valuationMethod: 'FIFO',
        movingAverageScope: null,
        standardCost: null,
        averageUnitCost: null,
      },
      stocks: [{ inventoryItemId: 'item-a', quantity: 4 }],
      layers: [
        {
          inventoryItemId: 'item-a',
          remainingQuantity: decimal(1),
          unitCost: decimal(4),
        },
        {
          inventoryItemId: 'item-a',
          remainingQuantity: decimal(3),
          unitCost: decimal(2),
        },
      ],
    });

    await expect(
      repository.estimateCost('tenant-a', 'product-a'),
    ).resolves.toMatchObject({
      basis: 'INVENTORY_VALUATION',
      totalCost: 5,
      status: 'COMPLETE',
    });
  });

  it('estimates moving-average inventory using the item valuation configuration', async () => {
    const { repository } = createCostRepository({
      ingredient: {
        valuationMethod: 'MOVING_WEIGHTED_AVERAGE',
        movingAverageScope: 'PER_ITEM',
        standardCost: null,
        averageUnitCost: decimal(2.25),
      },
    });

    await expect(
      repository.estimateCost('tenant-a', 'product-a'),
    ).resolves.toMatchObject({
      basis: 'INVENTORY_VALUATION',
      totalCost: 4.5,
      status: 'COMPLETE',
    });
  });
});
