import { IsIn, IsNumber, IsOptional, IsString, Length, Max, Min } from "class-validator";
import { MAX_LOAN_PRINCIPAL, MIN_LOAN_AMOUNT, MIN_MONTHLY_INSTALLMENT } from "../loan-limits";

const LOAN_TYPES = ["Loan", "Advance"] as const;

export class CreateLoanAdvanceRequestDto {
  @IsIn(LOAN_TYPES)
  type!: (typeof LOAN_TYPES)[number];

  /** INR 0.01 .. 10 crore. The repayment tenure limit (120 months) is enforced in the service together with monthlyInstallment. */
  @IsNumber()
  @Min(MIN_LOAN_AMOUNT)
  @Max(MAX_LOAN_PRINCIPAL)
  principal!: number;

  /** At least INR 1 and (service) at most the principal; principal / installment may not exceed 120 months. */
  @IsNumber()
  @Min(MIN_MONTHLY_INSTALLMENT)
  @Max(MAX_LOAN_PRINCIPAL)
  monthlyInstallment!: number;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  reason?: string;
}

export { LOAN_TYPES };
