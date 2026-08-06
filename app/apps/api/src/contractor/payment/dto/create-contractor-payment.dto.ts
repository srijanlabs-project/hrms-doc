import { IsDateString, IsIn, IsPositive, IsUUID } from "class-validator";

const TDS_SECTIONS = ["194J", "194C"] as const;

export class CreateContractorPaymentDto {
  @IsUUID()
  externalWorkerId!: string;

  @IsPositive()
  invoiceAmount!: number;

  @IsIn(TDS_SECTIONS)
  tdsSection!: (typeof TDS_SECTIONS)[number];

  @IsDateString()
  paymentDate!: string;
}

export { TDS_SECTIONS };
