import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ReverseInventoryMovementDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
