import { IsInt, IsString, IsArray, IsOptional, Min } from 'class-validator';

export class CreatePreguntaDto {
  @IsInt()
  testId: number;

  @IsString()
  texto: string;

  @IsArray()
  @IsString({ each: true })
  opciones: string[];

  @IsString()
  area: string;

  @IsString()
  tipo: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  orden?: number;
}
