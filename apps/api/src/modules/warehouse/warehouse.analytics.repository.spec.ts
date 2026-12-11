import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { WarehouseRepository } from './warehouse.repository';

describe('WarehouseRepository warehouse insights', () => {
  const warehouseFindFirst = jest.fn();
  const inventoryStockFindMany = jest.fn();
  const inventoryMovementGroupBy = jest.fn();
  const inventoryMovementFindMany = jest.fn();
  const inventoryCostLayerFindMany = jest.fn();
  const tenantFindUnique = jest.fn();
  let repository: WarehouseRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    warehouseFindFirst.mockResolvedValue({ id: 'warehouse-a' });
    inventoryStockFindMany.mockResolvedValue([]);
    inventoryMovementGroupBy.mockResolvedValue([]);
    inventoryMovementFindMany.mockResolvedValue([]);
    inventoryCostLayerFindMany.mockResolvedValue([]);
    tenantFindUnique.mockResolvedValue({ currencyCode: 'IDR' });
    repository = new WarehouseRepository({
      warehouse: { findFirst: warehouseFindFirst },
      inventoryStock: { findMany: inventoryStockFindMany },
      inventoryMovement: {
        groupBy: inventoryMovementGroupBy,
        findMany: inventoryMovementFindMany,
      },
      inventoryCostLayer: { findMany: inventoryCostLayerFindMany },
      tenant: { findUnique: tenantFindUnique },
    } as never);
  });

  it('aggregates warehouse stock by unit and movements by type', async () => {
    const lastMovementAt = new Date('2026-03-10T09:00:00.000Z');
    inventoryStockFindMany.mockResolvedValue([
      { quantity: 3, InventoryItem: { unit: 'kg' } },
      { quantity: 2, InventoryItem: { unit: 'kg' } },
      { quantity: 0, InventoryItem: { unit: 'pcs' } },
    ]);
    inventoryMovementGroupBy.mockResolvedValue([
      {
        type: 'STOCK_IN',
        _count: { _all: 2 },
        _max: { createdAt: lastMovementAt },
      },
      {
        type: 'SALE',
        _count: { _all: 1 },
        _max: { createdAt: new Date('2026-03-09T09:00:00.000Z') },
      },
    ]);

    await expect(
      repository.getAnalytics('warehouse-a', 'tenant-a'),
    ).resolves.toEqual({
      stockItemCount: 2,
      quantitiesByUnit: [
        { unit: 'kg', quantity: 5 },
        { unit: 'pcs', quantity: 0 },
      ],
      movementCount: 3,
      lastMovementAt,
      movementsByType: [
        { type: 'SALE', count: 1 },
        { type: 'STOCK_IN', count: 2 },
      ],
    });
    expect(inventoryMovementGroupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ['type'],
        where: { tenantId: 'tenant-a', warehouseId: 'warehouse-a' },
      }),
    );
  });

  it('calculates valued warehouse stock while reporting incomplete coverage', async () => {
    inventoryStockFindMany.mockResolvedValue([
      {
        quantity: 3,
        averageUnitCost: new Prisma.Decimal(7),
        InventoryItem: {
          id: 'item-valued',
          code: 'A',
          name: 'Coffee',
          unit: 'kg',
          valuationMethod: 'STANDARD_COST',
          movingAverageScope: null,
          standardCost: new Prisma.Decimal(2),
          averageUnitCost: null,
        },
      },
      {
        quantity: 2,
        averageUnitCost: null,
        InventoryItem: {
          id: 'item-unvalued',
          code: 'B',
          name: 'Milk',
          unit: 'l',
          valuationMethod: null,
          movingAverageScope: null,
          standardCost: null,
          averageUnitCost: null,
        },
      },
    ]);
    inventoryMovementFindMany.mockResolvedValue([
      { inventoryItemId: 'item-valued', quantity: 1 },
    ]);

    await expect(
      repository.getValuation('warehouse-a', 'tenant-a'),
    ).resolves.toEqual({
      currencyCode: 'IDR',
      status: 'INCOMPLETE',
      stockItemCount: 2,
      valuedItemCount: 1,
      unvaluedItemCount: 1,
      totalValue: null,
      items: [
        {
          inventoryItemId: 'item-valued',
          code: 'A',
          name: 'Coffee',
          quantity: 4,
          unit: 'kg',
          valuationMethod: 'STANDARD_COST',
          inventoryValue: '8',
        },
        {
          inventoryItemId: 'item-unvalued',
          code: 'B',
          name: 'Milk',
          quantity: 2,
          unit: 'l',
          valuationMethod: null,
          inventoryValue: null,
        },
      ],
    });
    expect(inventoryMovementFindMany).toHaveBeenCalledTimes(1);
  });

  it('sums FIFO layers and warehouse-scoped weighted-average stock costs', async () => {
    inventoryStockFindMany.mockResolvedValue([
      {
        quantity: 3,
        averageUnitCost: new Prisma.Decimal(99),
        InventoryItem: {
          id: 'item-fifo',
          code: 'F',
          name: 'Flour',
          unit: 'kg',
          valuationMethod: 'FIFO',
          movingAverageScope: null,
          standardCost: null,
          averageUnitCost: null,
        },
      },
      {
        quantity: 2,
        averageUnitCost: new Prisma.Decimal('2.5'),
        InventoryItem: {
          id: 'item-average',
          code: 'O',
          name: 'Oil',
          unit: 'l',
          valuationMethod: 'MOVING_WEIGHTED_AVERAGE',
          movingAverageScope: 'PER_WAREHOUSE',
          standardCost: null,
          averageUnitCost: null,
        },
      },
    ]);
    inventoryCostLayerFindMany.mockResolvedValue([
      {
        inventoryItemId: 'item-fifo',
        remainingQuantity: new Prisma.Decimal(1),
        unitCost: new Prisma.Decimal(2),
      },
      {
        inventoryItemId: 'item-fifo',
        remainingQuantity: new Prisma.Decimal(2),
        unitCost: new Prisma.Decimal(3),
      },
    ]);

    await expect(
      repository.getValuation('warehouse-a', 'tenant-a'),
    ).resolves.toMatchObject({
      status: 'VALUED',
      totalValue: '13',
      items: [
        { inventoryItemId: 'item-fifo', inventoryValue: '8' },
        { inventoryItemId: 'item-average', inventoryValue: '5' },
      ],
    });
  });

  it('does not return analytics or valuation for a warehouse outside the tenant', async () => {
    warehouseFindFirst.mockResolvedValue(null);

    await expect(
      repository.getAnalytics('foreign-warehouse', 'tenant-a'),
    ).rejects.toThrow(new NotFoundException('Warehouse not found'));
    await expect(
      repository.getValuation('foreign-warehouse', 'tenant-a'),
    ).rejects.toThrow(new NotFoundException('Warehouse not found'));
    expect(inventoryStockFindMany).not.toHaveBeenCalled();
    expect(inventoryMovementGroupBy).not.toHaveBeenCalled();
    expect(inventoryMovementFindMany).not.toHaveBeenCalled();
  });
});
