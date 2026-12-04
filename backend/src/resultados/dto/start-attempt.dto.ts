import { IsInt, Matches, Min } from 'class-validator';

export class StartAttemptDto {
  @IsInt()
  @Min(1)
  testId: number;

  @Matches(/^[a-f0-9]{64}$/)
  versionCatalogo: string;
}
