import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { CurrentUser } from '../../common/decorator/current-user.decorator';
import { PermissionGuard } from '../rbac/permission.guard';
import { Permissions } from '../../common/decorator/permissions.decorator';
import { PERMISSIONS } from '../rbac/permissions';
import type { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { UpdateProductKitchenSettingsDto } from './dto/update-product-kitchen-settings.dto';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('products')
export class ProductsController {
  constructor(private productsService: ProductsService) {}

  @Post()
  @Permissions(PERMISSIONS.PRODUCT_CREATE)
  create(
    @Body()
    body: CreateProductDto,

    @CurrentUser()
    user: JwtUser,
  ) {
    return this.productsService.create({
      ...body,
      tenantId: user.tenantId,
      sessionOutletId: user.outletId,
    });
  }

  @Get('stock-configuration')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  getStockConfiguration(@CurrentUser() user: JwtUser) {
    return this.productsService.getStockConfiguration(user.tenantId);
  }

  @Patch(':id/kitchen-settings')
  @Permissions(PERMISSIONS.PRODUCT_UPDATE)
  updateKitchenSettings(
    @Param('id') id: string,
    @Body() body: UpdateProductKitchenSettingsDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.productsService.updateKitchenSettings(
      id,
      user.tenantId,
      body,
      user.outletId,
    );
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.PRODUCT_UPDATE)
  update(
    @Param('id') id: string,
    @Body() body: UpdateProductDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.productsService.update(id, user.tenantId, body, user.outletId);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.PRODUCT_DELETE)
  remove(@Param('id') id: string, @CurrentUser() user: JwtUser) {
    return this.productsService.remove(id, user.tenantId, user.outletId);
  }

  @Get()
  @Permissions(PERMISSIONS.PRODUCT_READ)
  findAll(
    @Query() query: ListProductsQueryDto,
    @CurrentUser()
    user: JwtUser,
  ) {
    return this.productsService.findAll(user.tenantId, query, user.outletId);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  findOne(
    @Param('id')
    id: string,
    @CurrentUser()
    user: JwtUser,
  ) {
    return this.productsService.findOne(id, user.tenantId, user.outletId);
  }
}
