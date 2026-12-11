import { RecipesRepository } from './recipes.repository';
import { RecipesService } from './recipes.service';

describe('RecipesService', () => {
  const createRecipe = jest.fn();
  const findByProduct = jest.fn();
  const findAll = jest.fn();
  const findByInventoryItem = jest.fn();
  const duplicateRecipe = jest.fn();
  const setPublicationStatus = jest.fn();
  const estimateCost = jest.fn();
  const publishEvent = jest.fn();
  const repository = {
    createRecipe,
    findByProduct,
    findAll,
    findByInventoryItem,
    duplicateRecipe,
    setPublicationStatus,
    estimateCost,
  } as unknown as RecipesRepository;
  let service: RecipesService;

  beforeEach(() => {
    jest.clearAllMocks();
    publishEvent.mockResolvedValue(undefined);
    service = new RecipesService(repository, {
      publish: publishEvent,
    } as never);
  });

  it('creates a recipe with tenant, product, and inventory item quantities', async () => {
    createRecipe.mockResolvedValue({ id: 'recipe-a', tenantId: 'tenant-a' });
    const items = [
      { inventoryItemId: 'inventory-a', quantity: 2 },
      { inventoryItemId: 'inventory-b', quantity: 1 },
    ];

    await expect(
      service.create('tenant-a', 'user-a', {
        productId: 'product-a',
        items,
      }),
    ).resolves.toEqual(expect.objectContaining({ tenantId: 'tenant-a' }));
    expect(createRecipe).toHaveBeenCalledWith({
      tenantId: 'tenant-a',
      userId: 'user-a',
      productId: 'product-a',
      items,
    });
  });

  it('rejects invalid recipe invariants before persistence', async () => {
    await expect(
      service.create('tenant-a', 'user-a', {
        productId: 'product-a',
        items: [],
      }),
    ).rejects.toThrow('Recipe must contain at least one inventory item');
    await expect(
      service.create('tenant-a', 'user-a', {
        productId: 'product-a',
        items: [
          { inventoryItemId: 'inventory-a', quantity: 1 },
          { inventoryItemId: 'inventory-a', quantity: 1 },
        ],
      }),
    ).rejects.toThrow('Duplicate inventory items detected');
    expect(createRecipe).not.toHaveBeenCalled();
  });

  it('finds recipes through a tenant-scoped product lookup', async () => {
    findByProduct.mockResolvedValue(null);

    await expect(
      service.findByProduct('product-b', 'tenant-a'),
    ).resolves.toBeNull();
    expect(findByProduct).toHaveBeenCalledWith('product-b', 'tenant-a');
  });

  it('delegates recipe catalog queries with tenant scope', async () => {
    const query = { page: 1, limit: 20 };
    findAll.mockResolvedValue({ data: [], pagination: { total: 0 } });

    await expect(service.findAll('tenant-a', query)).resolves.toEqual({
      data: [],
      pagination: { total: 0 },
    });
    expect(findAll).toHaveBeenCalledWith('tenant-a', query);
  });

  it('delegates inventory item recipe usage with tenant scope', async () => {
    const query = { page: 1, limit: 20 };
    findByInventoryItem.mockResolvedValue({
      data: [],
      pagination: { total: 0 },
    });

    await expect(
      service.findByInventoryItem('inventory-a', 'tenant-a', query),
    ).resolves.toEqual({ data: [], pagination: { total: 0 } });
    expect(findByInventoryItem).toHaveBeenCalledWith(
      'inventory-a',
      'tenant-a',
      query,
    );
  });

  it('duplicates a recipe only through the tenant-scoped repository and emits invalidation', async () => {
    duplicateRecipe.mockResolvedValue({
      productId: 'target-product',
      revision: 1,
    });

    await service.duplicate(
      'tenant-a',
      'user-a',
      'source-product',
      'target-product',
    );

    expect(duplicateRecipe).toHaveBeenCalledWith({
      tenantId: 'tenant-a',
      userId: 'user-a',
      productId: 'source-product',
      targetProductId: 'target-product',
    });
    expect(publishEvent).toHaveBeenCalledWith({
      type: 'recipe.changed',
      payload: {
        tenantId: 'tenant-a',
        productId: 'target-product',
        revision: 1,
        action: 'duplicated',
      },
    });
  });

  it('requests a cost estimate using configured inventory valuation', async () => {
    estimateCost.mockResolvedValue({ status: 'INCOMPLETE' });

    await expect(
      service.estimateCost('tenant-a', 'product-a'),
    ).resolves.toEqual({ status: 'INCOMPLETE' });
    expect(estimateCost).toHaveBeenCalledWith('tenant-a', 'product-a');
  });
});
