import { IsIn, IsOptional, IsString, IsUUID, Length } from "class-validator";

const CATEGORIES = ["Value", "Story", "Photo", "Video"] as const;

export class CreateCultureLibraryItemDto {
  @IsString()
  @Length(2, 160)
  title!: string;

  @IsIn(CATEGORIES)
  category!: (typeof CATEGORIES)[number];

  @IsOptional()
  @IsString()
  @Length(0, 4000)
  body?: string;

  /** Id of a StoredFile already uploaded via POST /files. */
  @IsOptional()
  @IsUUID()
  fileId?: string;
}
