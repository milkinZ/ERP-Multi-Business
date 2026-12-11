import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class RecipePublicationDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedRevision!: number;
}
