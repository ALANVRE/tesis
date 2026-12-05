import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsDefined,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class DraftQuestionDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  id?: number | null;

  @IsString()
  @Matches(/\S/)
  @MaxLength(500)
  texto: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(/\S/, { each: true })
  @MaxLength(100, { each: true })
  opciones: string[];

  @IsString()
  @Matches(/\S/)
  @MaxLength(50)
  area: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(50)
  tipo: string;
}

export class DraftContentDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(150)
  nombre: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(2500)
  descripcion: string;

  @IsString()
  @MaxLength(3000)
  instrucciones: string;

  @IsBoolean()
  activo: boolean;

  @IsArray()
  @ArrayMaxSize(130)
  @ValidateNested({ each: true })
  @Type(() => DraftQuestionDto)
  preguntas: DraftQuestionDto[];
}

export class DraftRevisionDto {
  @IsUUID('4')
  revision: string;
}

export class SaveDraftDto extends DraftRevisionDto {
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => DraftContentDto)
  contenido: DraftContentDto;
}
