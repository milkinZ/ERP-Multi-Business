import { BadRequestException } from '@nestjs/common';
import { InventoryItemType } from '@prisma/client';

import { InventoryRepository } from './inventory.repository';
import { InventoryService } from './inventory.service';
import { InventoryController } from './inventory.controller';

describe('inventory item creation', () => {
  it('persists an ingredient under the authenticated tenant with its required unit', async () => {
    const created = {
      id: 'item-a',
      tenantId: 'tenant-a',
      code: 'ING-001',
      name: 'Coffee beans',
      unit: 'kg',
      type: InventoryItemType.INGREDIENT,
    };
    const prisma = {
      inventoryItem: {
        create: jest.fn().mockResolvedValue(created),
      },
    };
    const repository = new InventoryRepository(prisma as never);

    await expect(
      repository.createInventoryItem('tenant-a', {
        code: 'ING-001',
        name: ' Coffee beans ',
        unit: ' kg ',
        type: InventoryItemType.INGREDIENT,
      }),
    ).resolves.toBe(created);
    expect(prisma.inventoryItem.create).toHaveBeenCalledWith({
      data: {
        tenantId: 'tenant-a',
        code: 'ING-001',
        name: 'Coffee beans',
        description: null,
        unit: 'kg',
        type: InventoryItemType.INGREDIENT,
      },
    });
  });

  it('rejects ingredients without a stock unit before persistence', async () => {
    const create = jest.fn();
    const repository = new InventoryRepository({
      inventoryItem: { create },
    } as never);

    await expect(
      repository.createInventoryItem('tenant-a', {
        name: 'Coffee beans',
        type: InventoryItemType.INGREDIENT,
      }),
    ).rejects.toThrow(
      new BadRequestException('Ingredient inventory items require a unit'),
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('uses the authenticated tenant when creating through the inventory API', async () => {
    const createInventoryItem = jest.fn().mockResolvedValue({});
    const service = {
      createInventoryItem,
    } as unknown as InventoryService;
    const controller = new InventoryController(service, {} as never);
    const dto = {
      name: 'Coffee beans',
      unit: 'kg',
      type: InventoryItemType.INGREDIENT,
    };

    await controller.createItem(dto, {
      tenantId: 'tenant-a',
    } as never);

    expect(createInventoryItem).toHaveBeenCalledWith('tenant-a', dto);
  });
});
