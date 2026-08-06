import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, Length } from "class-validator";

export class AddPreboardingTasksDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @Length(1, 120, { each: true })
  /** e.g. "Ship welcome kit", "Assign onboarding buddy". */
  titles!: string[];
}
