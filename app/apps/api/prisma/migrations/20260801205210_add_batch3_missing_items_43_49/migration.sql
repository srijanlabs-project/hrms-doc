-- AlterTable
ALTER TABLE "expense_claims" ADD COLUMN     "distance_km" DOUBLE PRECISION,
ADD COLUMN     "gst_amount" DOUBLE PRECISION,
ADD COLUMN     "gst_number" TEXT,
ADD COLUMN     "policy_violation" TEXT,
ADD COLUMN     "vehicle_type" TEXT,
ADD COLUMN     "violation_acknowledged_at" TIMESTAMPTZ(6),
ADD COLUMN     "violation_acknowledged_by_user_id" UUID;

-- AlterTable
ALTER TABLE "loan_advances" ADD COLUMN     "interest_rate_percent" DOUBLE PRECISION,
ADD COLUMN     "total_interest_accrued" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "payroll_runs" ADD COLUMN     "processed_by_user_id" UUID;

-- AlterTable
ALTER TABLE "travel_advances" ADD COLUMN     "recovered_amount" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "esic_contribution_statuses" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "locked_in_until" DATE NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "esic_contribution_statuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mileage_rates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "vehicle_type" TEXT NOT NULL,
    "rate_per_km" DOUBLE PRECISION NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "mileage_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "culture_library_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "body" TEXT,
    "file_id" UUID,
    "published_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "culture_library_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "milestone_celebrations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "milestone_type" TEXT NOT NULL,
    "milestone_years" INTEGER,
    "celebrated_on" DATE NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "milestone_celebrations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "esic_contribution_statuses_employee_id_key" ON "esic_contribution_statuses"("employee_id");

-- CreateIndex
CREATE INDEX "esic_contribution_statuses_tenant_id_idx" ON "esic_contribution_statuses"("tenant_id");

-- CreateIndex
CREATE INDEX "mileage_rates_tenant_id_idx" ON "mileage_rates"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "mileage_rates_tenant_id_vehicle_type_key" ON "mileage_rates"("tenant_id", "vehicle_type");

-- CreateIndex
CREATE INDEX "culture_library_items_tenant_id_idx" ON "culture_library_items"("tenant_id");

-- CreateIndex
CREATE INDEX "milestone_celebrations_tenant_id_idx" ON "milestone_celebrations"("tenant_id");

-- CreateIndex
CREATE INDEX "milestone_celebrations_tenant_id_celebrated_on_idx" ON "milestone_celebrations"("tenant_id", "celebrated_on");

-- CreateIndex
CREATE UNIQUE INDEX "milestone_celebrations_employee_id_milestone_type_celebrate_key" ON "milestone_celebrations"("employee_id", "milestone_type", "celebrated_on");

-- AddForeignKey
ALTER TABLE "esic_contribution_statuses" ADD CONSTRAINT "esic_contribution_statuses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "esic_contribution_statuses" ADD CONSTRAINT "esic_contribution_statuses_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mileage_rates" ADD CONSTRAINT "mileage_rates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "culture_library_items" ADD CONSTRAINT "culture_library_items_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "stored_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "culture_library_items" ADD CONSTRAINT "culture_library_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestone_celebrations" ADD CONSTRAINT "milestone_celebrations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestone_celebrations" ADD CONSTRAINT "milestone_celebrations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "esic_contribution_statuses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "esic_contribution_statuses" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "esic_contribution_statuses"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "mileage_rates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mileage_rates" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "mileage_rates"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "culture_library_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "culture_library_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "culture_library_items"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "milestone_celebrations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "milestone_celebrations" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "milestone_celebrations"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
