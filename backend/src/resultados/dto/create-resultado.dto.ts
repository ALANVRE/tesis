import { IsInt, IsObject, Min } from 'class-validator';

export class CreateResultadoDto {
  @IsInt()
  @Min(1)
  testId: number;

  @IsObject()
  respuestas: Record<string, string>;
}
