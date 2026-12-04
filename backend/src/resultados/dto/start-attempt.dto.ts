import { IsInt, IsOptional, Matches, Min } from 'class-validator';

export class StartAttemptDto {
  @IsInt()
  @Min(1)
  testId: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  versionPublicada?: number | null;

  @Matches(/^[a-f0-9]{64}$/)
  versionCatalogo: string;
}
