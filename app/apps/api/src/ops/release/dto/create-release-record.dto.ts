import { IsIn, IsOptional, IsString, Length } from "class-validator";

const ENVIRONMENTS = ["Production", "Staging", "UAT"] as const;

export class CreateReleaseRecordDto {
  @IsString()
  @Length(1, 60)
  version!: string;

  @IsIn(ENVIRONMENTS)
  environment!: (typeof ENVIRONMENTS)[number];

  @IsOptional()
  @IsString()
  @Length(0, 1000)
  notes?: string;
}
