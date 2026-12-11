import { BadRequestException } from '@nestjs/common';
import { InventoryItemType } from '@prisma/client';

import { InventoryRepository } from './inventory.repository';

describe('inventory item updates and soft deletion', () => {
  it('updates only an active item in the authenticated tenant', async () => {
    const updated = {
      id: 'item-a',
      tenantId: 'tenant-a',
      code: 'ING-01',
      name: 'Coffee beans',
      description: 'Arabica',
      unit: 'kg',
      type: InventoryItemType.INGREDIENT,
      isActive: true,
    };
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce({
        id: 'item-a',
        type: InventoryItemType.INGREDIENT,
        unit: 'kg',
      })
      .mockResolvedValueOnce(updated);
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const repository = new InventoryRepository({
      inventoryItem: { findFirst, updateMany },
    } as never);

    await expect(
      repository.updateInventoryItem('tenant-a', 'item-a', {
        name: ' Coffee beans ',
        description: ' Arabica ',
      }),
    ).resolves.toBe(updated);

    expect(findFirst).toHaveBeenNthCalledWith(1, {
      where: { id: 'item-a', tenantId: 'tenant-a', isActive: true },
      select: { id: true, type: true, unit: true },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'item-a', tenantId: 'tenant-a', isActive: true },
      data: { name: 'Coffee beans', description: 'Arabica' },
    });
  });

  it('does not allow clearing the unit from an ingredient item', async () => {
    const updateMany = jest.fn();
    const repository = new InventoryRepository({
      inventoryItem: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'item-a',
          type: InventoryItemType.INGREDIENT,
          unit: 'kg',
        }),
        updateMany,
      },
    } as never);

    await expect(
      repository.updateInventoryItem('tenant-a', 'item-a', { unit: null }),
    ).rejects.toThrow(
      new BadRequestException('Ingredient inventory items require a unit'),
    );
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('archives an item with a tenant-scoped soft delete', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const repository = new InventoryRepository({
      inventoryItem: { updateMany },
    } as never);

    await expect(
      repository.deactivateInventoryItem('tenant-a', 'item-a'),
    ).resolves.toEqual({ id: 'item-a', isActive: false });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'item-a', tenantId: 'tenant-a', isActive: true },
      data: { isActive: false },
    });
  });
});
