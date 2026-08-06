import { IsIn } from "class-validator";

const PROFICIENCY_LEVELS = ["Beginner", "Intermediate", "Advanced", "Expert"] as const;

export class SetSkillTargetDto {
  @IsIn(PROFICIENCY_LEVELS)
  targetProficiencyLevel!: (typeof PROFICIENCY_LEVELS)[number];
}
