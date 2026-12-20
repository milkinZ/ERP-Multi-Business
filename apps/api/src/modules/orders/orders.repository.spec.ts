import { ConflictException } from '@nestjs/common';
import { OrderStatus, PaymentStatus, Prisma } from '@prisma/client';

import { OrdersRepository } from './orders.repository';

describe('OrdersRepository', () => {
  const updateMany = jest.fn();
  const findFirst = jest.fn();
  const transaction = jest.fn();
  const tx = {
    salesOrder: { updateMany, findFirst },
  };
  let repository: OrdersRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    transaction.mockImplementation(
      (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    repository = new OrdersRepository(
      { $transaction: transaction } as never,
      { getForTenant: jest.fn() } as never,
    );
  });

  it('cancels the order and releases reservations in one transaction', async () => {
    updateMany.mockResolvedValue({ count: 1 });
    findFirst.mockResolvedValue({ id: 'order-a', status: 'CANCELLED' });
    const releaseReservation = jest.fn<
      Promise<unknown>,
      [Prisma.TransactionClient]
    >(() => Promise.resolve());

    await repository.cancelOrder(
      'order-a',
      'tenant-a',
      'outlet-a',
      releaseReservation,
    );

    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: 'order-a',
        tenantId: 'tenant-a',
        status: { not: 'COMPLETED' },
        outletId: 'outlet-a',
      },
      data: { status: 'CANCELLED' },
    });

    expect(releaseReservation).toHaveBeenCalledWith(tx);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'order-a', tenantId: 'tenant-a', outletId: 'outlet-a' },
      }),
    );
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('limits order products to tenant-wide and current-outlet assignments', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    repository = new OrdersRepository(
      { product: { findMany } } as never,
      { getForTenant: jest.fn() } as never,
    );

    await repository.findProductsByIds(['product-a'], 'tenant-a', 'outlet-a');

    expect(findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['product-a'] },
        tenantId: 'tenant-a',
        OR: [{ outletId: null }, { outletId: 'outlet-a' }],
      },
    });
  });

  it('applies tenant, outlet, status, payment, search, date, and pagination filters', async () => {
    const order = { id: 'order-a' };
    const findMany = jest.fn().mockResolvedValue([order]);
    const count = jest.fn().mockResolvedValue(21);
    repository = new OrdersRepository(
      { salesOrder: { findMany, count } } as never,
      { getForTenant: jest.fn() } as never,
    );

    const fromDate = new Date('2026-01-01');
    const toDate = new Date('2026-01-31');
    const where = {
      tenantId: 'tenant-a',
      outletId: 'outlet-a',
      Outlet: { is: { tenantId: 'tenant-a' } },
      status: OrderStatus.COMPLETED,
      paymentStatus: PaymentStatus.PAID,
      OR: [
        {
          orderNumber: {
            contains: 'ORD-10',
            mode: 'insensitive',
          },
        },
        {
          id: {
            contains: 'ORD-10',
            mode: 'insensitive',
          },
        },
      ],
      createdAt: {
        gte: fromDate,
        lt: new Date('2026-02-01'),
      },
    };

    await expect(
      repository.findAll('tenant-a', 'outlet-a', {
        status: OrderStatus.COMPLETED,
        paymentStatus: PaymentStatus.PAID,
        search: ' ORD-10 ',
        fromDate,
        toDate,
        sortBy: 'totalAmount',
        sortOrder: 'asc',
        skip: 20,
        take: 10,
      }),
    ).resolves.toEqual({ data: [order], total: 21 });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where,
        orderBy: [{ totalAmount: 'asc' }, { id: 'asc' }],
        skip: 20,
        take: 10,
      }),
    );
    expect(count).toHaveBeenCalledWith({ where });
  });

  it('keeps tenant-wide list queries within the authenticated tenant', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    repository = new OrdersRepository(
      { salesOrder: { findMany, count } } as never,
      { getForTenant: jest.fn() } as never,
    );

    await repository.findAll('tenant-a', null);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tenantId: 'tenant-a' } }),
    );
    expect(count).toHaveBeenCalledWith({ where: { tenantId: 'tenant-a' } });
  });

  it('does not drop an explicitly empty outlet scope', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    repository = new OrdersRepository(
      { salesOrder: { findMany, count } } as never,
      { getForTenant: jest.fn() } as never,
    );

    await repository.findAll('tenant-a', '');

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tenantId: 'tenant-a',
          outletId: '',
          Outlet: { is: { tenantId: 'tenant-a' } },
        },
      }),
    );
  });

  it('does not allow tenant-wide orders to use outlet-only products', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    repository = new OrdersRepository(
      { product: { findMany } } as never,
      { getForTenant: jest.fn() } as never,
    );

    await repository.findProductsByIds(['product-a'], 'tenant-a', null);

    expect(findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['product-a'] },
        tenantId: 'tenant-a',
        outletId: null,
      },
    });
  });

  it('rolls back cancellation when reservation release fails', async () => {
    updateMany.mockResolvedValue({ count: 1 });
    const failure = new Error('Reservation release failed');
    const releaseReservation = jest
      .fn<Promise<unknown>, [Prisma.TransactionClient]>()
      .mockRejectedValue(failure);

    await expect(
      repository.cancelOrder('order-a', 'tenant-a', null, releaseReservation),
    ).rejects.toBe(failure);

    expect(findFirst).not.toHaveBeenCalled();
  });

  it('rejects a new order beyond the monthly cap before writing the order', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ currencyCode: 'IDR' }]),
      subscriptionMonthlyUsage: {
        upsert: jest.fn().mockResolvedValue({ orderCount: 2 }),
      },
      salesOrder: {
        create: jest.fn(),
        findUnique: jest.fn(),
      },
      salesOrderItem: { createMany: jest.fn() },
    };
    const getForTenant = jest.fn().mockResolvedValue({
      planType: 'FREE',
      maxMonthlyOrders: 1,
    });
    transaction.mockImplementation(
      (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    repository = new OrdersRepository(
      { $transaction: transaction } as never,
      { getForTenant } as never,
    );

    await expect(
      repository.createOrder('tenant-a', null, 'ORDER-OVER-LIMIT', 100, []),
    ).rejects.toThrow(ConflictException);

    expect(tx.subscriptionMonthlyUsage.upsert).toHaveBeenCalled();
    expect(tx.salesOrder.create).not.toHaveBeenCalled();
    expect(tx.salesOrderItem.createMany).not.toHaveBeenCalled();
  });

  it('allows the order that reaches the monthly cap and supports unlimited plans', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ currencyCode: 'IDR' }]),
      subscriptionMonthlyUsage: {
        upsert: jest.fn().mockResolvedValue({ orderCount: 1 }),
      },
      salesOrder: {
        create: jest.fn().mockResolvedValue({ id: 'order-a' }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'order-a',
          SalesOrderItem: [],
        }),
      },
      salesOrderItem: { createMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
    const getForTenant = jest.fn().mockResolvedValue({
      planType: 'ENTERPRISE',
      maxMonthlyOrders: 1,
    });
    transaction.mockImplementation(
      (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    repository = new OrdersRepository(
      { $transaction: transaction } as never,
      { getForTenant } as never,
    );

    const created = await repository.createOrder(
      'tenant-a',
      null,
      'ORDER-AT-LIMIT',
      100,
      [],
    );

    expect(created.planUsage).toMatchObject({
      ordersUsed: 1,
      monthlyOrderLimit: 1,
      limitReached: true,
      overLimit: false,
    });
    expect(tx.salesOrder.create).toHaveBeenCalledTimes(1);
    expect(tx.salesOrderItem.createMany).toHaveBeenCalledWith({ data: [] });

    getForTenant.mockResolvedValue({
      planType: 'ENTERPRISE',
      maxMonthlyOrders: null,
    });
    tx.subscriptionMonthlyUsage.upsert.mockResolvedValue({
      orderCount: 2000,
    });
    const unlimited = await repository.createOrder(
      'tenant-a',
      null,
      'ORDER-UNLIMITED',
      100,
      [],
    );

    expect(unlimited.planUsage).toMatchObject({
      ordersUsed: 2000,
      monthlyOrderLimit: null,
      limitReached: false,
      overLimit: false,
    });
    expect(tx.salesOrder.create).toHaveBeenCalledTimes(2);
  });
});
