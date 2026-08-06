import { IsIn, IsOptional, IsString, IsUUID, Length } from "class-validator";

const SCOPES = ["Tenant", "LegalEntity", "Department", "State"] as const;

export class AssignCalendarDto {
  @IsIn(SCOPES)
  scope!: (typeof SCOPES)[number];

  @IsOptional()
  @IsUUID()
  scopeId?: string;

  /** Only meaningful when scope = "State" — an Indian state name. */
  @IsOptional()
  @IsString()
  @Length(1, 60)
  scopeState?: string;
}
