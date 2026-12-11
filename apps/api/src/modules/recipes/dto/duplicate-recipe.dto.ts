import { IsString, MaxLength } from 'class-validator';

export class DuplicateRecipeDto {
  @IsString()
  @MaxLength(191)
  targetProductId!: string;
}
