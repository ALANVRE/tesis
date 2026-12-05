import { IsObject, IsUUID } from 'class-validator';

export class CreateResultadoDto {
  @IsUUID('4')
  attemptId: string;

  @IsObject()
  respuestas: Record<string, string>;
}
