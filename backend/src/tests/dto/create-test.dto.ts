import { IsString, IsInt, IsBoolean, IsOptional, Min } from 'class-validator';

export class CreateTestDto {
  @IsString()
  nombre: string;

  @IsString()
  descripcion: string;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @IsString()
  tiempo: string;

  @IsInt()
  @Min(1)
  preguntas: number;

  @IsOptional()
  @IsString()
  tipo?: string;
}
