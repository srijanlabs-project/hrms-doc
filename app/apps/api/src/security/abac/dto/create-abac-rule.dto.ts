import { IsIn, IsOptional, IsString, Length } from "class-validator";

const OPERATORS = ["Equals", "NotEquals", "In"] as const;
const EFFECTS = ["Allow", "Deny"] as const;

export class CreateAbacRuleDto {
  @IsString()
  @Length(1, 120)
  name!: string;

  @IsString()
  @Length(1, 120)
  resourceType!: string;

  @IsString()
  @Length(1, 120)
  attribute!: string;

  @IsIn(OPERATORS)
  operator!: (typeof OPERATORS)[number];

  @IsString()
  @Length(1, 500)
  value!: string;

  @IsOptional()
  @IsIn(EFFECTS)
  effect?: (typeof EFFECTS)[number];
}
