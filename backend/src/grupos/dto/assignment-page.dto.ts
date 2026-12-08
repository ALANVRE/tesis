import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class AssignmentPageDto {
  @IsIn(['grupo', 'estudiante'])
  kind: 'grupo' | 'estudiante' = 'estudiante';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  after = 0;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  recipientId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;
}
