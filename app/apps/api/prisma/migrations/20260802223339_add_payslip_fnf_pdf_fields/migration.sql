-- AlterTable
ALTER TABLE "fnf_cases" ADD COLUMN     "ex_gratia_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "lta_amount" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "payroll_run_results" ADD COLUMN     "adhoc_deductions" JSONB;

-- AlterTable
ALTER TABLE "tax_profiles" ADD COLUMN     "esic_number" TEXT,
ADD COLUMN     "pension_account_number" TEXT,
ADD COLUMN     "pf_account_number" TEXT,
ADD COLUMN     "uan" TEXT;
