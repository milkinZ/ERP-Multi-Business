import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateProductDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsString()
  sku?: string | null;

  @IsOptional()
  @IsString()
  outletId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  price?: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  kitchenCategory?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  kitchenPrepTimeMinutes?: number | null;
}
