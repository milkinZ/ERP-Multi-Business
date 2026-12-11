import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { BaseRepository } from '../../core/database/repositories/base.repository';
import { PrismaService } from '../../core/database/prisma.service';
import { SupplierAggregate } from './domain/supplier.aggregate';
import { ListSuppliersQueryDto } from './dto/list-suppliers-query.dto';

@Injectable()
export class SupplierRepository extends BaseRepository {
  constructor(protected readonly prisma: PrismaService) {
    super(prisma);
  }

  async findAll(tenantId: string, query: ListSuppliersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.SupplierWhereInput = {
      tenantId,
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search
        ? {
            OR: [
              {
                name: { contains: query.search, mode: 'insensitive' as const },
              },
              {
                email: { contains: query.search, mode: 'insensitive' as const },
              },
              {
                phone: { contains: query.search, mode: 'insensitive' as const },
              },
              {
                address: {
                  contains: query.search,
                  mode: 'insensitive' as const,
                },
              },
              {
                contactPerson: {
                  contains: query.search,
                  mode: 'insensitive' as const,
                },
              },
              {
                taxNumber: {
                  contains: query.search,
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.SupplierOrderByWithRelationInput =
      query.sortBy === 'name'
        ? { name: query.sortOrder ?? 'asc' }
        : { createdAt: query.sortOrder ?? 'desc' };
    const [data, total] = await Promise.all([
      this.prisma.supplier.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [orderBy, { id: 'desc' }],
      }),
      this.prisma.supplier.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string, tenantId: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id, tenantId },
    });

    if (!supplier) {
      return null;
    }

    return SupplierAggregate.create({
      id: supplier.id,
      tenantId: supplier.tenantId,
      name: supplier.name,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      contactPerson: supplier.contactPerson,
      taxNumber: supplier.taxNumber,
      isActive: supplier.isActive,
      createdAt: supplier.createdAt,
    });
  }

  async findWorkspace(id: string, tenantId: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id, tenantId },
    });
    if (!supplier) return null;

    const now = new Date();
    const [
      purchaseOrders,
      purchaseOrderCount,
      purchaseOrderSpend,
      invoices,
      postedCredits,
      paymentAllocations,
      offers,
      purchaseItems,
    ] = await Promise.all([
      this.prisma.purchaseOrder.findMany({
        where: { supplierId: id, tenantId },
        include: {
          PurchaseOrderItem: {
            include: {
              InventoryItem: {
                select: { id: true, code: true, name: true, unit: true },
              },
            },
          },
          Warehouse: { select: { id: true, name: true, code: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 10,
      }),
      this.prisma.purchaseOrder.count({ where: { supplierId: id, tenantId } }),
      this.prisma.purchaseOrder.aggregate({
        where: {
          supplierId: id,
          tenantId,
          status: { notIn: ['CANCELLED', 'REJECTED'] },
        },
        _sum: { totalAmount: true },
      }),
      this.prisma.supplierInvoice.findMany({
        where: { supplierId: id, tenantId, status: { not: 'VOID' } },
        include: {
          PaymentAllocations: { select: { allocatedAmount: true } },
        },
      }),
      this.prisma.supplierCreditNote.aggregate({
        where: { supplierId: id, tenantId, status: 'POSTED' },
        _sum: { grossAmount: true },
      }),
      this.prisma.supplierPaymentAllocation.aggregate({
        where: {
          tenantId,
          Invoice: { supplierId: id, status: { not: 'VOID' } },
        },
        _sum: { allocatedAmount: true },
      }),
      this.prisma.supplierItemOffer.findMany({
        where: { supplierId: id, tenantId },
        include: {
          InventoryItem: {
            select: {
              id: true,
              code: true,
              name: true,
              unit: true,
              isActive: true,
            },
          },
        },
        orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
        take: 100,
      }),
      this.prisma.purchaseOrderItem.findMany({
        where: {
          PurchaseOrder: { supplierId: id, tenantId },
        },
        include: {
          InventoryItem: {
            select: {
              id: true,
              code: true,
              name: true,
              unit: true,
              isActive: true,
            },
          },
        },
      }),
    ]);

    const completedStatuses = new Set(['RECEIVED', 'COMPLETED']);
    const openStatuses = new Set([
      'DRAFT',
      'PENDING',
      'APPROVED',
      'PARTIALLY_RECEIVED',
    ]);
    const allOrders = await this.prisma.purchaseOrder.findMany({
      where: { supplierId: id, tenantId },
      select: {
        status: true,
        expectedDeliveryDate: true,
        completedAt: true,
        receivedAt: true,
        totalAmount: true,
      },
    });
    const completedOrders = allOrders.filter((order) =>
      completedStatuses.has(order.status),
    );
    const openOrders = allOrders.filter((order) =>
      openStatuses.has(order.status),
    );
    const cancelledOrders = allOrders.filter((order) =>
      ['CANCELLED', 'REJECTED'].includes(order.status),
    );
    const deliverySamples = allOrders.filter(
      (order) =>
        (order.completedAt || order.receivedAt) && order.expectedDeliveryDate,
    );
    const onTimeDeliveries = deliverySamples.filter((order) => {
      const deliveredAt = order.completedAt || order.receivedAt;
      return deliveredAt && deliveredAt <= order.expectedDeliveryDate!;
    }).length;

    let orderedQuantity = 0;
    let receivedQuantity = 0;
    for (const item of purchaseItems) {
      orderedQuantity += item.quantity;
      receivedQuantity += item.receivedQuantity;
    }

    let invoiceGross = new Prisma.Decimal(0);
    let invoicePaidAllocations = new Prisma.Decimal(0);
    let openInvoices = 0;
    let overdueInvoices = 0;
    for (const invoice of invoices) {
      if (!['PAID', 'VOID'].includes(invoice.status)) openInvoices += 1;
      if (
        invoice.dueDate &&
        invoice.dueDate < now &&
        !['PAID', 'VOID'].includes(invoice.status)
      )
        overdueInvoices += 1;
      invoiceGross = invoiceGross.add(invoice.grossAmount);
      for (const allocation of invoice.PaymentAllocations) {
        invoicePaidAllocations = invoicePaidAllocations.add(
          allocation.allocatedAmount,
        );
      }
    }
    const paidAmount =
      paymentAllocations._sum.allocatedAmount ?? invoicePaidAllocations;
    const creditAmount =
      postedCredits._sum.grossAmount ?? new Prisma.Decimal(0);
    const outstanding = invoiceGross.sub(paidAmount).sub(creditAmount);

    const itemIds = new Set([
      ...purchaseItems.map((item) => item.inventoryItemId),
      ...offers.map((offer) => offer.inventoryItemId),
    ]);
    const itemMap = new Map<
      string,
      {
        id: string;
        code: string;
        name: string;
        unit: string | null;
        isActive: boolean;
      }
    >();
    for (const item of purchaseItems)
      itemMap.set(item.inventoryItemId, item.InventoryItem);
    for (const offer of offers)
      itemMap.set(offer.inventoryItemId, offer.InventoryItem);
    const stockRows = itemIds.size
      ? await this.prisma.inventoryStock.findMany({
          where: {
            inventoryItemId: { in: [...itemIds] },
            InventoryItem: { tenantId },
          },
          select: { inventoryItemId: true, quantity: true },
        })
      : [];
    const stockByItem = new Map<string, number>();
    for (const stock of stockRows) {
      stockByItem.set(
        stock.inventoryItemId,
        (stockByItem.get(stock.inventoryItemId) ?? 0) + stock.quantity,
      );
    }
    const inventory = [...itemIds].map((inventoryItemId) => {
      const item = itemMap.get(inventoryItemId);
      const matchingItems = purchaseItems.filter(
        (purchaseItem) => purchaseItem.inventoryItemId === inventoryItemId,
      );
      const matchingOffer = offers.find(
        (offer) => offer.inventoryItemId === inventoryItemId,
      );
      return {
        inventoryItemId,
        code: item?.code ?? null,
        name: item?.name ?? null,
        unit: item?.unit ?? null,
        isActive: item?.isActive ?? false,
        orderedQuantity: matchingItems.reduce(
          (sum, purchaseItem) => sum + purchaseItem.quantity,
          0,
        ),
        receivedQuantity: matchingItems.reduce(
          (sum, purchaseItem) => sum + purchaseItem.receivedQuantity,
          0,
        ),
        stockQuantity: stockByItem.get(inventoryItemId) ?? 0,
        currentOffer: matchingOffer
          ? {
              id: matchingOffer.id,
              unitPrice: matchingOffer.unitPrice,
              currencyCode: matchingOffer.currencyCode,
              supplierSku: matchingOffer.supplierSku,
              effectiveFrom: matchingOffer.effectiveFrom,
              effectiveTo: matchingOffer.effectiveTo,
            }
          : null,
      };
    });

    const currencyCode =
      invoices[0]?.currencyCode ??
      purchaseOrders[0]?.currencyCode ??
      (
        await this.prisma.tenant.findUnique({
          where: { id: tenantId },
          select: { currencyCode: true },
        })
      )?.currencyCode ??
      null;

    return {
      supplier: {
        id: supplier.id,
        name: supplier.name,
        isActive: supplier.isActive,
        tenantId: supplier.tenantId,
      },
      purchaseOrderHistory: {
        data: purchaseOrders,
        pagination: {
          total: purchaseOrderCount,
          take: 10,
          hasMore: purchaseOrderCount > 10,
        },
      },
      spend: {
        currencyCode,
        purchaseOrderTotal: new Prisma.Decimal(
          purchaseOrderSpend._sum.totalAmount ?? 0,
        ),
        invoiceGross,
        paidAmount,
        creditAmount,
      },
      balances: {
        currencyCode,
        openInvoices,
        overdueInvoices,
        outstandingBalance: outstanding.isNegative()
          ? new Prisma.Decimal(0)
          : outstanding,
      },
      performance: {
        totalOrders: allOrders.length,
        completedOrders: completedOrders.length,
        openOrders: openOrders.length,
        cancelledOrders: cancelledOrders.length,
        onTimeDeliveryRate:
          deliverySamples.length === 0
            ? null
            : onTimeDeliveries / deliverySamples.length,
        receiptCompletionRate:
          orderedQuantity === 0 ? null : receivedQuantity / orderedQuantity,
      },
      inventory,
    };
  }

  async findOffers(
    supplierId: string,
    tenantId: string,
    query: {
      inventoryItemId?: string;
      asOf?: Date;
      skip: number;
      take: number;
    },
  ) {
    const where: Prisma.SupplierItemOfferWhereInput = {
      supplierId,
      tenantId,
      ...(query.inventoryItemId
        ? { inventoryItemId: query.inventoryItemId }
        : {}),
      ...(query.asOf
        ? {
            AND: [
              { effectiveFrom: { lte: query.asOf } },
              {
                OR: [
                  { effectiveTo: null },
                  { effectiveTo: { gt: query.asOf } },
                ],
              },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.supplierItemOffer.findMany({
        where,
        include: {
          InventoryItem: {
            select: { id: true, code: true, name: true, unit: true },
          },
        },
        skip: query.skip,
        take: query.take,
        orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.supplierItemOffer.count({ where }),
    ]);

    return {
      data,
      pagination: {
        skip: query.skip,
        take: query.take,
        total,
        hasMore: query.skip + data.length < total,
      },
    };
  }

  async createOffer(
    supplierId: string,
    tenantId: string,
    input: {
      inventoryItemId: string;
      unit: string;
      supplierSku?: string;
      unitPrice: number;
      minimumOrderQuantity?: number;
      leadTimeDays?: number;
      effectiveFrom: Date;
      effectiveTo?: Date;
    },
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const suppliers = await tx.$queryRaw<
          Array<{ id: string; isActive: boolean }>
        >`
            SELECT "id", "isActive"
            FROM "Supplier"
            WHERE "id" = ${supplierId} AND "tenantId" = ${tenantId}
            FOR UPDATE
          `;
        if (!suppliers[0]) return null;
        if (!suppliers[0].isActive) {
          throw new BadRequestException(
            'Inactive suppliers cannot receive new offers',
          );
        }

        const items = await tx.$queryRaw<
          Array<{ id: string; unit: string | null }>
        >`
            SELECT "id", "unit"
            FROM "InventoryItem"
            WHERE "id" = ${input.inventoryItemId} AND "tenantId" = ${tenantId}
            FOR UPDATE
          `;
        const item = items[0];
        if (!item) {
          throw new BadRequestException('Inventory item not found');
        }
        if (!item.unit || input.unit !== item.unit) {
          throw new BadRequestException(
            'Supplier offer unit must match the inventory item base unit',
          );
        }

        const tenants = await tx.$queryRaw<
          Array<{ currencyCode: string | null }>
        >`
            SELECT "currencyCode"
            FROM "Tenant"
            WHERE "id" = ${tenantId} AND "deletedAt" IS NULL
            FOR SHARE
          `;
        const currencyCode = tenants[0]?.currencyCode?.trim();
        if (!currencyCode) {
          throw new BadRequestException(
            'Configure the tenant base currency before adding supplier offers',
          );
        }
        if (
          input.effectiveTo &&
          input.effectiveTo.getTime() <= input.effectiveFrom.getTime()
        ) {
          throw new BadRequestException(
            'Offer end date must be later than its start date',
          );
        }

        const overlap = await tx.supplierItemOffer.findFirst({
          where: {
            tenantId,
            supplierId,
            inventoryItemId: input.inventoryItemId,
            effectiveFrom: input.effectiveTo
              ? { lt: input.effectiveTo }
              : undefined,
            OR: [
              { effectiveTo: null },
              { effectiveTo: { gt: input.effectiveFrom } },
            ],
          },
          select: { id: true },
        });
        if (overlap) {
          throw new ConflictException(
            'Supplier offers for the same item cannot have overlapping effective dates',
          );
        }

        return tx.supplierItemOffer.create({
          data: {
            tenantId,
            supplierId,
            inventoryItemId: input.inventoryItemId,
            supplierSku: input.supplierSku?.trim() || null,
            unit: input.unit,
            unitPrice: new Prisma.Decimal(input.unitPrice),
            currencyCode,
            minimumOrderQuantity:
              input.minimumOrderQuantity === undefined
                ? null
                : new Prisma.Decimal(input.minimumOrderQuantity),
            leadTimeDays: input.leadTimeDays ?? null,
            effectiveFrom: input.effectiveFrom,
            effectiveTo: input.effectiveTo ?? null,
          },
          include: {
            InventoryItem: {
              select: { id: true, code: true, name: true, unit: true },
            },
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async closeOffer(
    supplierId: string,
    offerId: string,
    tenantId: string,
    effectiveTo: Date,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const offer = await tx.supplierItemOffer.findFirst({
          where: { id: offerId, supplierId, tenantId },
          select: { id: true, inventoryItemId: true, effectiveFrom: true },
        });
        if (!offer) return null;

        await tx.$queryRaw<Array<{ id: string }>>`
            SELECT "id"
            FROM "InventoryItem"
            WHERE "id" = ${offer.inventoryItemId} AND "tenantId" = ${tenantId}
            FOR UPDATE
          `;
        if (effectiveTo.getTime() <= offer.effectiveFrom.getTime()) {
          throw new BadRequestException(
            'Offer end date must be later than its start date',
          );
        }
        const nextOffer = await tx.supplierItemOffer.findFirst({
          where: {
            supplierId,
            tenantId,
            inventoryItemId: offer.inventoryItemId,
            id: { not: offer.id },
            effectiveFrom: { lt: effectiveTo },
            OR: [
              { effectiveTo: null },
              { effectiveTo: { gt: offer.effectiveFrom } },
            ],
          },
          select: { id: true },
        });
        if (nextOffer) {
          throw new ConflictException(
            'Closing this offer would overlap another effective offer',
          );
        }
        return tx.supplierItemOffer.update({
          where: { id: offer.id },
          data: { effectiveTo },
          include: {
            InventoryItem: {
              select: { id: true, code: true, name: true, unit: true },
            },
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async create(data: {
    tenantId: string;
    name: string;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    contactPerson?: string | null;
    taxNumber?: string | null;
  }) {
    const persisted = await this.prisma.supplier.create({
      data: {
        name: data.name,
        phone: data.phone,
        email: data.email,
        address: data.address,
        contactPerson: data.contactPerson,
        taxNumber: data.taxNumber,
        tenantId: data.tenantId,
      },
    });

    return SupplierAggregate.create({
      id: persisted.id,
      tenantId: persisted.tenantId,
      name: persisted.name,
      phone: persisted.phone,
      email: persisted.email,
      address: persisted.address,
      contactPerson: persisted.contactPerson,
      taxNumber: persisted.taxNumber,
      isActive: persisted.isActive,
      createdAt: persisted.createdAt,
    });
  }

  async update(
    id: string,
    tenantId: string,
    data: {
      name?: string;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
      contactPerson?: string | null;
      taxNumber?: string | null;
      isActive?: boolean;
    },
  ) {
    const updated = await this.prisma.supplier.updateMany({
      where: { id, tenantId },
      data: {
        name: data.name,
        phone: data.phone === null ? null : (data.phone ?? undefined),
        email: data.email === null ? null : (data.email ?? undefined),
        address: data.address === null ? null : (data.address ?? undefined),
        contactPerson:
          data.contactPerson === null
            ? null
            : (data.contactPerson ?? undefined),
        taxNumber:
          data.taxNumber === null ? null : (data.taxNumber ?? undefined),
        isActive: data.isActive,
      },
    });

    if (updated.count !== 1) {
      return null;
    }

    return this.findOne(id, tenantId);
  }

  async delete(id: string, tenantId: string) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const supplier = await tx.supplier.findFirst({
            where: { id, tenantId },
            select: { id: true },
          });
          if (!supplier) return null;

          const purchaseOrder = await tx.purchaseOrder.findFirst({
            where: { supplierId: id, tenantId },
            select: { id: true },
          });
          const offer = await tx.supplierItemOffer.findFirst({
            where: { supplierId: id, tenantId },
            select: { id: true },
          });
          if (purchaseOrder || offer) {
            const deactivated = await tx.supplier.updateMany({
              where: { id, tenantId },
              data: { isActive: false },
            });
            return deactivated.count === 1 ? { id, deactivated: true } : null;
          }

          const deleted = await tx.supplier.deleteMany({
            where: { id, tenantId },
          });
          return deleted.count === 1 ? { id, deactivated: false } : null;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        !['P2003', 'P2034'].includes(error.code)
      ) {
        throw error;
      }

      const hasPurchaseOrder = await this.prisma.purchaseOrder.findFirst({
        where: { supplierId: id, tenantId },
        select: { id: true },
      });
      const hasOffer = await this.prisma.supplierItemOffer.findFirst({
        where: { supplierId: id, tenantId },
        select: { id: true },
      });
      if (!hasPurchaseOrder && !hasOffer) throw error;

      const deactivated = await this.prisma.supplier.updateMany({
        where: { id, tenantId },
        data: { isActive: false },
      });
      return deactivated.count === 1 ? { id, deactivated: true } : null;
    }
  }
}
