import { ArrayMaxSize, ArrayUnique, IsArray, IsUUID } from "class-validator";

export class ReorderFormFieldPlacementsDto {
  /** Every placement id of the form, in the desired display order. */
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  placementIds!: string[];
}
