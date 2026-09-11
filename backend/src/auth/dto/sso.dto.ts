import { IsOptional, IsString, IsEmail, IsInt } from 'class-validator';

export class SsoDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  nombre?: string;

  @IsOptional()
  @IsInt()
  grupoId?: number;
}
