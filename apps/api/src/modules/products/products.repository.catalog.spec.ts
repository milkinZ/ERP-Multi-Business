import { ProductsRepository } from './products.repository';

describe('ProductsRepository catalog queries', () => {
  it('keeps the existing unfiltered list response for legacy callers', async () => {
    const records = [{ id: 'product-a' }];
    const findMany = jest.fn().mockResolvedValue(records);
    const repository = new ProductsRepository({
      product: { findMany },
    } as never);

    await expect(repository.findAll('tenant-a', {})).resolves.toBe(records);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tenantId: 'tenant-a' } }),
    );
  });

  it('searches and paginates inside the requested tenant and status', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'product-a' }]);
    const count = jest.fn().mockResolvedValue(21);
    const repository = new ProductsRepository({
      product: { findMany, count },
    } as never);
    const where = {
      tenantId: 'tenant-a',
      isActive: true,
      OR: [
        { name: { contains: 'coffee', mode: 'insensitive' } },
        { sku: { contains: 'coffee', mode: 'insensitive' } },
        { description: { contains: 'coffee', mode: 'insensitive' } },
      ],
    };

    await expect(
      repository.findAll('tenant-a', {
        page: 2,
        limit: 10,
        search: ' coffee ',
        status: 'ACTIVE',
      }),
    ).resolves.toEqual({
      data: [{ id: 'product-a' }],
      pagination: { page: 2, limit: 10, total: 21, totalPages: 3 },
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where,
        skip: 10,
        take: 10,
      }),
    );
    expect(count).toHaveBeenCalledWith({ where });
  });

  it('limits outlet sessions to tenant-wide and matching outlet products', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const repository = new ProductsRepository({
      product: { findMany },
    } as never);

    await repository.findAll('tenant-a', {}, 'outlet-a');

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tenantId: 'tenant-a',
          OR: [{ outletId: null }, { outletId: 'outlet-a' }],
        },
      }),
    );
  });

  it('updates product and linked inventory details in tenant scope', async () => {
    const updatedProduct = { id: 'product-a', name: 'Updated coffee' };
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce({
        id: 'product-a',
        inventoryItemId: 'inventory-a',
      })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(updatedProduct);
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const inventoryUpdate = jest.fn().mockResolvedValue({});
    const transaction = jest.fn((callback: (tx: unknown) => unknown) =>
      Promise.resolve(
        callback({
          product: { findFirst, updateMany },
          inventoryItem: { update: inventoryUpdate },
        }),
      ),
    );
    const repository = new ProductsRepository({
      $transaction: transaction,
    } as never);

    await expect(
      repository.updateCatalogProduct('product-a', 'tenant-a', {
        name: 'Updated coffee',
        sku: 'COFFEE-2',
      }),
    ).resolves.toBe(updatedProduct);

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'product-a', tenantId: 'tenant-a' },
      data: { name: 'Updated coffee', sku: 'COFFEE-2' },
    });
    expect(inventoryUpdate).toHaveBeenCalledWith({
      where: { id: 'inventory-a' },
      data: { name: 'Updated coffee', code: 'COFFEE-2' },
    });
    expect(findFirst).toHaveBeenNthCalledWith(1, {
      where: { id: 'product-a', tenantId: 'tenant-a' },
      select: { id: true, inventoryItemId: true, outletId: true },
    });
  });

  it('deactivates only an active product in the requested tenant', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const repository = new ProductsRepository({
      product: { updateMany },
    } as never);

    await expect(
      repository.deactivate('product-a', 'tenant-a'),
    ).resolves.toEqual({ id: 'product-a', isActive: false });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'product-a', tenantId: 'tenant-a', isActive: true },
      data: { isActive: false },
    });
  });

  it('deactivates only products assigned to the current outlet', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const repository = new ProductsRepository({
      product: { updateMany },
    } as never);

    await repository.deactivate('product-a', 'tenant-a', 'outlet-a');

    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: 'product-a',
        tenantId: 'tenant-a',
        isActive: true,
        outletId: 'outlet-a',
      },
      data: { isActive: false },
    });
  });
});
