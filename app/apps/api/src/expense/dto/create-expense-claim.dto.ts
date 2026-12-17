import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, IsUUID, Length, Max, Min } from "class-validator";
import { IsCalendarDate } from "../../common/validators/calendar-date";

const EXPENSE_CATEGORIES = ["Travel", "Lodging", "Meals", "Transport", "Mileage", "OfficeSupplies", "Other"] as const;

export class CreateExpenseClaimDto {
  @IsIn(EXPENSE_CATEGORIES)
  category!: (typeof EXPENSE_CATEGORIES)[number];

  /** INR 0.01 .. 1 crore per claim (finite numbers only; 1e308 and 1e-9 are rejected). */
  @IsNumber()
  @Min(0.01)
  @Max(10_000_000)
  amount!: number;

  @IsCalendarDate({ withinYears: 2 })
  expenseDate!: string;

  @IsOptional()
  @IsString()
  @Length(0, 120)
  merchant?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  businessPurpose?: string;

  /** Wave 3 W4·E16 gap closure ("travel expense settlement") — links this claim to a trip. */
  @IsOptional()
  @IsUUID()
  travelRequestId?: string;

  /** Wave 3 W4·E17 gap closure ("receipts") — id of a StoredFile already uploaded via POST /files. */
  @IsOptional()
  @IsUUID()
  receiptFileId?: string;

  /** Only meaningful for category = "Mileage" — resolves an active MileageRate to compute `amount` server-side. */
  /** 0.01 .. 100,000 km. */
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(100_000)
  distanceKm?: number;

  @IsOptional()
  @IsIn(["Car", "Bike"])
  vehicleType?: "Car" | "Bike";

  /** GST input-credit capture — plain data, no GSTN validation or live reconciliation. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10_000_000)
  gstAmount?: number;

  @IsOptional()
  @IsString()
  @Length(0, 20)
  gstNumber?: string;

  /** Set to true to knowingly submit a claim identical to an existing one (same date, amount, category). */
  @IsOptional()
  @IsBoolean()
  acknowledgeDuplicate?: boolean;
}
