import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { ListSalesOrdersQueryDto } from './dto/list-sales-orders-query.dto';

describe('ListSalesOrdersQueryDto', () => {
  it('transforms and validates list filters', async () => {
    const dto = plainToInstance(ListSalesOrdersQueryDto, {
      status: 'COMPLETED',
      paymentStatus: 'PAID',
      outletId: ' outlet-a ',
      skip: '20',
      take: '50',
      search: ' ORD-100 ',
      fromDate: '2026-01-01',
      toDate: '2026-01-31',
      sortBy: 'orderNumber',
      sortOrder: 'asc',
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toMatchObject({
      status: 'COMPLETED',
      paymentStatus: 'PAID',
      outletId: 'outlet-a',
      skip: 20,
      take: 50,
      search: 'ORD-100',
      fromDate: '2026-01-01',
      toDate: '2026-01-31',
      sortBy: 'orderNumber',
      sortOrder: 'asc',
    });
  });

  it('rejects invalid pagination, status, date, outlet, and sort parameters', async () => {
    const dto = plainToInstance(ListSalesOrdersQueryDto, {
      skip: '-1',
      take: '101',
      status: 'UNKNOWN',
      paymentStatus: 'UNKNOWN',
      fromDate: 'not-a-date',
      outletId: '   ',
      sortBy: 'outletId',
      sortOrder: 'sideways',
    });

    expect(await validate(dto)).not.toHaveLength(0);
  });
});
