import { IsInt, IsObject, Matches, Min } from 'class-validator';

export class CreateResultadoDto {
  @IsInt()
  @Min(1)
  testId: number;

  @Matches(/^[a-f0-9]{64}$/)
  versionCatalogo: string;

  @IsObject()
  respuestas: Record<string, string>;
}
