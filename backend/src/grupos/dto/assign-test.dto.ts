import { IsInt, IsOptional, IsArray } from 'class-validator';

export class AssignTestDto {
  @IsInt()
  testId: number;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  grupoIds?: number[];

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  estudianteIds?: number[];
}
