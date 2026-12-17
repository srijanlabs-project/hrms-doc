import { IsNumber, IsString, Length, Matches, Min, Max } from "class-validator";

export class UpsertPriorEmploymentIncomeDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: "financialYear must look like 2026-27" })
  financialYear!: string;

  @IsString()
  @Length(1, 160)
  priorEmployerName!: string;

  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  grossSalary!: number;

  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  tdsDeducted!: number;
}
