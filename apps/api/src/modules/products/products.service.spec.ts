import { ConflictException, ForbiddenException } from '@nestjs/common';

import { ProductsService } from './products.service';
import { ProductsRepository } from './products.repository';

describe('ProductsService', () => {
  const createFromDto = jest.fn();
  const findAll = jest.fn();
  const findProductDetail = jest.fn();
  const updateCatalogProduct = jest.fn();
  const deactivate = jest.fn();
  const repository = {
    createFromDto,
    findAll,
    findProductDetail,
    updateCatalogProduct,
    deactivate,
  } as unknown as ProductsRepository;
  let service: ProductsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ProductsService({} as never, repository);
  });

  it('creates a product in the trusted tenant scope', async () => {
    const product = { id: 'product-a', tenantId: 'tenant-a' };
    createFromDto.mockResolvedValue(product);

    await expect(
      service.create({
        name: 'Coffee',
        price: 250,
        sku: 'COFFEE-1',
        tenantId: 'tenant-a',
      }),
    ).resolves.toBe(product);
    expect(createFromDto).toHaveBeenCalledWith({
      name: 'Coffee',
      description: null,
      kitchenCategory: null,
      kitchenPrepTimeMinutes: null,
      price: 250,
      sku: 'COFFEE-1',
      stockMode: undefined,
      inventoryUnit: undefined,
      outletId: null,
      tenantId: 'tenant-a',
    });
  });

  it('preserves repository conflict errors', async () => {
    const conflict = new ConflictException('SKU already exists');
    createFromDto.mockRejectedValue(conflict);

    await expect(
      service.create({ name: 'Coffee', price: 250, tenantId: 'tenant-a' }),
    ).rejects.toBe(conflict);
  });

  it('preserves tenant scope for reads and not-found results', async () => {
    findAll.mockResolvedValue([]);
    findProductDetail.mockResolvedValue({ id: 'product-b' });

    const query = { page: 1, limit: 20, status: 'ALL' as const };
    await expect(service.findAll('tenant-a', query)).resolves.toEqual([]);
    await expect(service.findOne('product-b', 'tenant-a')).resolves.toEqual({
      id: 'product-b',
    });
    expect(findAll).toHaveBeenCalledWith('tenant-a', query, undefined);
    expect(findProductDetail).toHaveBeenCalledWith(
      'product-b',
      'tenant-a',
      undefined,
    );
  });

  it('creates products in the current outlet and rejects cross-outlet assignments', async () => {
    createFromDto.mockResolvedValue({ id: 'product-a' });

    await service.create({
      name: 'Coffee',
      price: 250,
      tenantId: 'tenant-a',
      outletId: 'outlet-a',
      sessionOutletId: 'outlet-a',
    });

    expect(createFromDto).toHaveBeenCalledWith(
      expect.objectContaining({ outletId: 'outlet-a' }),
    );
    await expect(
      service.create({
        name: 'Coffee',
        price: 250,
        tenantId: 'tenant-a',
        outletId: 'outlet-b',
        sessionOutletId: 'outlet-a',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('normalizes editable product fields before updating', async () => {
    const product = { id: 'product-a', tenantId: 'tenant-a' };
    updateCatalogProduct.mockResolvedValue(product);

    await expect(
      service.update('product-a', 'tenant-a', {
        name: '  Updated name  ',
        description: '  Updated description  ',
        sku: '  SKU-2  ',
        kitchenCategory: '  Hot Food ',
        kitchenPrepTimeMinutes: null,
        price: 500,
        outletId: 'outlet-b',
      }),
    ).resolves.toBe(product);
    expect(updateCatalogProduct).toHaveBeenCalledWith(
      'product-a',
      'tenant-a',
      {
        name: 'Updated name',
        description: 'Updated description',
        sku: 'SKU-2',
        kitchenCategory: 'hot food',
        kitchenPrepTimeMinutes: null,
        price: 500,
        outletId: 'outlet-b',
      },
      undefined,
    );
  });

  it('rejects empty updates and reports missing products', async () => {
    await expect(service.update('product-a', 'tenant-a', {})).rejects.toThrow(
      'At least one product field is required',
    );

    updateCatalogProduct.mockResolvedValue(null);
    await expect(
      service.update('missing-product', 'tenant-a', { name: 'Updated' }),
    ).rejects.toThrow('Product not found');
  });

  it('deactivates products through tenant-scoped repository operations', async () => {
    const result = { id: 'product-a', isActive: false };
    deactivate.mockResolvedValue(result);

    await expect(service.remove('product-a', 'tenant-a')).resolves.toBe(result);
    expect(deactivate).toHaveBeenCalledWith('product-a', 'tenant-a', undefined);

    deactivate.mockResolvedValue(null);
    await expect(service.remove('missing-product', 'tenant-a')).rejects.toThrow(
      'Product not found',
    );
  });
});
