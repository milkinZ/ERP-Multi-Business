import { ProductsRepository } from './products.repository';

describe('ProductsRepository.findProductDetail', () => {
  it('returns tenant-scoped catalog and operations detail with related records', async () => {
    const product = {
      id: 'product-a',
      name: 'Mocha',
      price: 42000,
      Recipe: { RecipeItem: [{ InventoryItem: { name: 'Cocoa' } }] },
    };
    const findFirst = jest
      .fn<Promise<unknown>, [Record<string, unknown>]>()
      .mockResolvedValue(product);
    const repository = new ProductsRepository({
      product: { findFirst },
    } as never);

    await expect(
      repository.findProductDetail('product-a', 'tenant-a', 'outlet-a'),
    ).resolves.toBe(product);
    const query = findFirst.mock.calls[0]?.[0];
    expect(query?.where).toEqual({
      id: 'product-a',
      tenantId: 'tenant-a',
      OR: [{ outletId: null }, { outletId: 'outlet-a' }],
    });
    expect(query?.include).toHaveProperty('Tenant', {
      select: { currencyCode: true },
    });
    expect(query?.include).toHaveProperty('InventoryItem');
    expect(query?.include).toHaveProperty('Recipe');
  });
});
