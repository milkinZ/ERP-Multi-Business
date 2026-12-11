import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

describe('ProductsController', () => {
  const create = jest.fn();
  const findAll = jest.fn();
  const findOne = jest.fn();
  const update = jest.fn();
  const remove = jest.fn();
  const service = {
    create,
    findAll,
    findOne,
    update,
    remove,
  } as unknown as ProductsService;
  let controller: ProductsController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new ProductsController(service);
  });

  it('derives tenantId from authenticated user instead of request payload', async () => {
    create.mockResolvedValue({ id: 'product-a', tenantId: 'tenant-a' });

    await controller.create(
      { name: 'Coffee', price: 250, tenantId: 'attacker-tenant' } as never,
      { userId: 'user-a', tenantId: 'tenant-a', permissions: [] } as never,
    );

    expect(create).toHaveBeenCalledWith({
      name: 'Coffee',
      price: 250,
      tenantId: 'tenant-a',
      sessionOutletId: undefined,
    });
  });

  it('uses authenticated tenant scope for list and item reads', async () => {
    findAll.mockResolvedValue([]);
    findOne.mockResolvedValue(null);
    const user = { tenantId: 'tenant-a' } as never;
    const query = { page: 1, limit: 20, status: 'ALL' as const };

    await controller.findAll(query, user);
    await controller.findOne('product-b', user);

    expect(findAll).toHaveBeenCalledWith('tenant-a', query, undefined);
    expect(findOne).toHaveBeenCalledWith('product-b', 'tenant-a', undefined);
  });

  it('uses the authenticated tenant for update and deletion', async () => {
    const user = { tenantId: 'tenant-a' } as never;
    const updateDto = { name: 'Updated product' };
    update.mockResolvedValue({ id: 'product-a' });
    remove.mockResolvedValue({ id: 'product-a', isActive: false });

    await controller.update('product-a', updateDto, user);
    await controller.remove('product-a', user);

    expect(update).toHaveBeenCalledWith(
      'product-a',
      'tenant-a',
      updateDto,
      undefined,
    );
    expect(remove).toHaveBeenCalledWith('product-a', 'tenant-a', undefined);
  });
});
