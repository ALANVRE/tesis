import { IsEmail, IsString, MinLength, MaxLength } from 'class-validator';

export class LoginDto {
  @MaxLength(150)
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password: string;
}
