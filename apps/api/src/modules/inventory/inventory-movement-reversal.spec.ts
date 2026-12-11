import { BadRequestException } from '@nestjs/common';
import { InventoryMovementType } from '@prisma/client';

import { InventoryRepository } from './inventory.repository';

describe('inventory movement reversal', () => {
  function createRepository({
    original,
    stock,
  }: {
    original: Record<string, unknown>;
    stock: Record<string, unknown> | null;
  }) {
    const reversal = {
      id: 'movement-reversal',
      type: InventoryMovementType.ADJUSTMENT,
      referenceType: 'MANUAL_REVERSAL',
      referenceId: 'movement-original',
    };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'movement-original' }]),
      inventoryMovement: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(original)
          .mockResolvedValueOnce(null),
        create: jest.fn().mockResolvedValue(reversal),
        findUniqueOrThrow: jest.fn().mockResolvedValue(reversal),
      },
      inventoryItem: {
        findFirst: jest.fn().mockResolvedValue({ isActive: true }),
      },
      warehouse: {
        findFirst: jest.fn().mockResolvedValue({ isActive: true }),
      },
      inventoryStock: {
        findFirst: jest.fn().mockResolvedValue(stock),
        update: jest.fn(),
        create: jest.fn(),
      },
    };
    const prisma = {
      $transaction: jest.fn(
        (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };
    const costing = {
      lockItem: jest.fn(),
      issue: jest.fn(),
      receive: jest.fn(),
    };
    const repository = new InventoryRepository(
      prisma as never,
      costing as never,
    );
    return { repository, tx, costing };
  }

  it('records an opposite adjustment linked to the original movement', async () => {
    const original = {
      id: 'movement-original',
      tenantId: 'tenant-a',
      type: InventoryMovementType.ADJUSTMENT,
      quantity: 3,
      inventoryItemId: 'item-a',
      warehouseId: 'warehouse-a',
      referenceType: null,
      referenceId: null,
      unitCost: null,
    };
    const { repository, tx, costing } = createRepository({
      original,
      stock: { id: 'stock-a', quantity: 10 },
    });

    await expect(
      repository.reverseMovement(
        'tenant-a',
        original.id,
        'user-a',
        'Correction',
      ),
    ).resolves.toMatchObject({ id: 'movement-reversal' });

    expect(tx.inventoryStock.update).toHaveBeenCalledWith({
      where: { id: 'stock-a' },
      data: { quantity: 7 },
    });
    expect(tx.inventoryMovement.create).toHaveBeenCalledWith({
      data: {
        tenantId: 'tenant-a',
        warehouseId: 'warehouse-a',
        inventoryItemId: 'item-a',
        type: InventoryMovementType.ADJUSTMENT,
        quantity: -3,
        beforeQuantity: 10,
        afterQuantity: 7,
        referenceType: 'MANUAL_REVERSAL',
        referenceId: original.id,
        createdById: 'user-a',
        note: `Reversal of ${original.id}: Correction`,
      },
    });
    expect(costing.issue).toHaveBeenCalledWith(tx, {
      tenantId: 'tenant-a',
      inventoryItemId: 'item-a',
      warehouseId: 'warehouse-a',
      quantity: 3,
      movementId: 'movement-reversal',
    });
  });

  it('rejects a reversal that would make stock negative', async () => {
    const original = {
      id: 'movement-original',
      tenantId: 'tenant-a',
      type: InventoryMovementType.STOCK_IN,
      quantity: 5,
      inventoryItemId: 'item-a',
      warehouseId: 'warehouse-a',
      referenceType: null,
      referenceId: null,
      unitCost: null,
    };
    const { repository, tx } = createRepository({
      original,
      stock: { id: 'stock-a', quantity: 2 },
    });

    await expect(
      repository.reverseMovement('tenant-a', original.id, 'user-a'),
    ).rejects.toThrow(
      new BadRequestException(
        'Insufficient stock to reverse this inventory movement',
      ),
    );
    expect(tx.inventoryMovement.create).not.toHaveBeenCalled();
  });
});
