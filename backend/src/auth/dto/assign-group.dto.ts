import { IsInt, Min, ValidateIf } from 'class-validator';

export class AssignGroupDto {
  @ValidateIf((body: AssignGroupDto) => body.grupoId !== null)
  @IsInt()
  @Min(1)
  grupoId: number | null;
}
