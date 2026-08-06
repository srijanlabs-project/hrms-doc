import { ArrayMaxSize, IsArray, IsEmail, IsIn, IsOptional, IsString, IsUUID, Length } from "class-validator";

const CANDIDATE_SOURCES = ["Direct", "Referral", "JobBoard", "Agency"] as const;

export class CreateCandidateDto {
  @IsString()
  @Length(2, 120)
  fullName!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsIn(CANDIDATE_SOURCES)
  source?: (typeof CANDIDATE_SOURCES)[number];

  /** Set when source is "Agency". */
  @IsOptional()
  @IsUUID()
  vendorId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  tags?: string[];

  /** Self-disclosed, optional — pipeline reporting only, never a screening input. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  diversityTags?: string[];

  @IsOptional()
  @IsString()
  @Length(0, 1000)
  notes?: string;
}
