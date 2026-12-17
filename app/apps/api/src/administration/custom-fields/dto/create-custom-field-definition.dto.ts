import { IsArray, IsBoolean, IsIn, IsOptional, IsString, Length } from "class-validator";
import { CUSTOM_FIELD_ENTITY_TYPES } from "../custom-field-entity-types";

const ENTITY_TYPES = CUSTOM_FIELD_ENTITY_TYPES;
const FIELD_TYPES = ["Text", "Number", "Date", "Boolean", "Select"] as const;

export class CreateCustomFieldDefinitionDto {
  /** Employee, Candidate, Asset, Visitor, ExpenseClaim — see custom-field-entity-types.ts. */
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
