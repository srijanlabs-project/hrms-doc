-- AlterTable
ALTER TABLE "statutory_compliance_settings" ADD COLUMN     "tan_number" TEXT;

-- AlterTable
ALTER TABLE "work_calendar_assignments" ADD COLUMN     "scope_state" TEXT;

-- CreateTable
CREATE TABLE "prior_employment_incomes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "financial_year" TEXT NOT NULL,
    "prior_employer_name" TEXT NOT NULL,
    "gross_salary" DOUBLE PRECISION NOT NULL,
    "tds_deducted" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "prior_employment_incomes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statutory_slabs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "state" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "threshold" DOUBLE PRECISION,
    "amount" DOUBLE PRECISION,
    "employee_amount" DOUBLE PRECISION,
    "employer_amount" DOUBLE PRECISION,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "statutory_slabs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contractor_payments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "external_worker_id" UUID NOT NULL,
    "invoice_amount" DOUBLE PRECISION NOT NULL,
    "tds_section" TEXT NOT NULL,
    "tds_rate" DOUBLE PRECISION NOT NULL,
    "tds_amount" DOUBLE PRECISION NOT NULL,
    "net_payable" DOUBLE PRECISION NOT NULL,
    "payment_date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMPTZ(6),

    CONSTRAINT "contractor_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "prior_employment_incomes_tenant_id_idx" ON "prior_employment_incomes"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "prior_employment_incomes_tenant_id_employee_id_financial_ye_key" ON "prior_employment_incomes"("tenant_id", "employee_id", "financial_year");

-- CreateIndex
CREATE INDEX "statutory_slabs_tenant_id_idx" ON "statutory_slabs"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "statutory_slabs_tenant_id_state_type_key" ON "statutory_slabs"("tenant_id", "state", "type");

-- CreateIndex
CREATE INDEX "contractor_payments_tenant_id_idx" ON "contractor_payments"("tenant_id");

-- CreateIndex
CREATE INDEX "contractor_payments_tenant_id_external_worker_id_idx" ON "contractor_payments"("tenant_id", "external_worker_id");

-- AddForeignKey
ALTER TABLE "prior_employment_incomes" ADD CONSTRAINT "prior_employment_incomes_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prior_employment_incomes" ADD CONSTRAINT "prior_employment_incomes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statutory_slabs" ADD CONSTRAINT "statutory_slabs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_payments" ADD CONSTRAINT "contractor_payments_external_worker_id_fkey" FOREIGN KEY ("external_worker_id") REFERENCES "external_workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_payments" ADD CONSTRAINT "contractor_payments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "prior_employment_incomes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "prior_employment_incomes" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "prior_employment_incomes"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "statutory_slabs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "statutory_slabs" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "statutory_slabs"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "contractor_payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contractor_payments" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "contractor_payments"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
