import { IsHexColor, IsOptional, IsUUID } from "class-validator";

export class UpdateTenantBrandingDto {
  @IsOptional()
  @IsUUID()
  logoFileId?: string;

  @IsOptional()
  @IsUUID()
  faviconFileId?: string;

  @IsOptional()
  @IsHexColor()
  primaryColor?: string;
}
