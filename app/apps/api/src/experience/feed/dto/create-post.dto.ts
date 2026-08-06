import { IsOptional, IsString, IsUUID, Length } from "class-validator";

export class CreatePostDto {
  @IsString() @Length(1, 2000) body!: string;
  @IsOptional() @IsUUID() communityId?: string;
  /** "Social feed media uploads" catalog gap closure — id of a StoredFile already uploaded via POST /files. */
  @IsOptional() @IsUUID() fileId?: string;
}
