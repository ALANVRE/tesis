import { IsString, IsInt, IsObject, IsOptional } from 'class-validator';

export class CreateResultadoDto {
  @IsOptional()
  @IsString()
  estudiante?: string;

  @IsInt()
  testId: number;

  @IsString()
  testNombre: string;

  @IsObject()
  respuestas: Record<string, string>;

  @IsOptional()
  @IsString()
  tipo?: string;
}
