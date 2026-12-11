import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProductStockMode } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { ProductsRepository } from './products.repository';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class ProductsService {
  constructor(
    private prisma: PrismaService,
    private readonly productsRepository: ProductsRepository,
  ) {}

  async create(data: {
    name: string;
    description?: string;
    sku?: string;
    kitchenCategory?: string;
    kitchenPrepTimeMinutes?: number;
    price: number;
    tenantId: string;
    stockMode?: ProductStockMode;
    inventoryUnit?: string;
    outletId?: string | null;
    sessionOutletId?: string | null;
  }) {
    if (data.kitchenCategory !== undefined && !data.kitchenCategory.trim()) {
      throw new BadRequestException('Kitchen category must not be empty');
    }

    return this.productsRepository.createFromDto({
      tenantId: data.tenantId,
      name: data.name,
      description: data.description ?? null,
      sku: data.sku ?? null,
      kitchenCategory: data.kitchenCategory ?? null,
      kitchenPrepTimeMinutes: data.kitchenPrepTimeMinutes ?? null,
      price: data.price,
      stockMode: data.stockMode,
      inventoryUnit: data.inventoryUnit,
      outletId: this.resolveOutletAssignment(
        data.outletId,
        data.sessionOutletId,
      ),
    });
  }

  findAll(
    tenantId: string,
    query: ListProductsQueryDto,
    outletId?: string | null,
  ) {
    return this.productsRepository.findAll(tenantId, query, outletId);
  }

  getStockConfiguration(tenantId: string) {
    return this.productsRepository.getStockConfiguration(tenantId);
  }

  findOne(id: string, tenantId: string, outletId?: string | null) {
    return this.productsRepository.findProductDetail(id, tenantId, outletId);
  }

  async update(
    id: string,
    tenantId: string,
    data: UpdateProductDto,
    sessionOutletId?: string | null,
  ) {
    if (
      data.name === undefined &&
      data.description === undefined &&
      data.sku === undefined &&
      data.price === undefined &&
      data.outletId === undefined &&
      data.kitchenCategory === undefined &&
      data.kitchenPrepTimeMinutes === undefined
    ) {
      throw new BadRequestException('At least one product field is required');
    }

    const normalized = {
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.description !== undefined
        ? { description: data.description?.trim() || null }
        : {}),
      ...(data.sku !== undefined ? { sku: data.sku?.trim() || null } : {}),
      ...(data.price !== undefined ? { price: data.price } : {}),
      ...(data.outletId !== undefined
        ? {
            outletId: this.resolveOutletAssignment(
              data.outletId,
              sessionOutletId,
            ),
          }
        : {}),
      ...(data.kitchenCategory !== undefined
        ? {
            kitchenCategory:
              data.kitchenCategory?.trim().toLocaleLowerCase('en-US') || null,
          }
        : {}),
      ...(data.kitchenPrepTimeMinutes !== undefined
        ? { kitchenPrepTimeMinutes: data.kitchenPrepTimeMinutes }
        : {}),
    };
    if (normalized.name !== undefined && !normalized.name) {
      throw new BadRequestException('Product name must not be empty');
    }

    try {
      const updated = await this.productsRepository.updateCatalogProduct(
        id,
        tenantId,
        normalized,
        sessionOutletId,
      );
      if (!updated) throw new NotFoundException('Product not found');
      return updated;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('SKU already exists');
      }
      throw error;
    }
  }

  async remove(id: string, tenantId: string, outletId?: string | null) {
    const deleted = await this.productsRepository.deactivate(
      id,
      tenantId,
      outletId,
    );
    if (!deleted) throw new NotFoundException('Product not found');
    return deleted;
  }

  async updateKitchenSettings(
    id: string,
    tenantId: string,
    data: {
      kitchenCategory?: string | null;
      kitchenPrepTimeMinutes?: number | null;
    },
    outletId?: string | null,
  ) {
    if (
      data.kitchenCategory === undefined &&
      data.kitchenPrepTimeMinutes === undefined
    ) {
      throw new BadRequestException('At least one Kitchen setting is required');
    }

    if (data.kitchenCategory !== undefined && data.kitchenCategory !== null) {
      if (!data.kitchenCategory.trim()) {
        throw new BadRequestException('Kitchen category must not be empty');
      }
    }

    const updated = await this.productsRepository.updateKitchenSettings(
      id,
      tenantId,
      data,
      outletId,
    );
    if (!updated) throw new NotFoundException('Product not found');
    return updated;
  }

  private resolveOutletAssignment(
    requestedOutletId?: string | null,
    sessionOutletId?: string | null,
  ) {
    if (sessionOutletId) {
      if (
        requestedOutletId !== undefined &&
        requestedOutletId !== sessionOutletId
      ) {
        throw new ForbiddenException(
          'Products in this session can only be assigned to its current outlet',
        );
      }
      return sessionOutletId;
    }

    return requestedOutletId ?? null;
  }
}
