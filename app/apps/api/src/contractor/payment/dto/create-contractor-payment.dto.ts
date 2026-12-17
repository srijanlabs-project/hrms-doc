import { IsDateString, IsIn, IsPositive, IsUUID, Max } from "class-validator";

const TDS_SECTIONS = ["194J", "194C"] as const;

export class CreateContractorPaymentDto {
  @IsUUID()
  externalWorkerId!: string;

  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  invoiceAmount!: number;

  @IsIn(TDS_SECTIONS)
  tdsSection!: (typeof TDS_SECTIONS)[number];

  @IsDateString()
  paymentDate!: string;
}

export { TDS_SECTIONS };
