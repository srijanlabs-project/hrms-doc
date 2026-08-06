import { IsArray, IsBoolean, IsIn, IsOptional, IsString, Length } from "class-validator";

const ENTITY_TYPES = ["Employee"] as const;
const FIELD_TYPES = ["Text", "Number", "Date", "Boolean", "Select"] as const;

export class CreateCustomFieldDefinitionDto {
  /** v1 pilot scope — Employee only, proving the pattern; extending to other entities is a follow-up. */
  @IsIn(ENTITY_TYPES)
  entityType!: (typeof ENTITY_TYPES)[number];

  @IsString()
  @Length(1, 60)
  fieldKey!: string;

  @IsString()
  @Length(1, 120)
  label!: string;

  @IsIn(FIELD_TYPES)
  fieldType!: (typeof FIELD_TYPES)[number];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;
}
