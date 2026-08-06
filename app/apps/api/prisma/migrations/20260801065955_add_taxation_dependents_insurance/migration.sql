-- AlterTable
ALTER TABLE "tax_profiles" ADD COLUMN     "regime_elected_for_fy" TEXT;

-- CreateTable
CREATE TABLE "insurance_policies" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "policy_type" TEXT NOT NULL,
    "insurer_name" TEXT NOT NULL,
    "policy_number" TEXT NOT NULL,
    "sum_insured" DOUBLE PRECISION NOT NULL,
    "effective_from" DATE NOT NULL,
    "effective_to" DATE,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "insurance_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "insurance_enrollments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "policy_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "enrolled_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'Active',

    CONSTRAINT "insurance_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "insurance_claims" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "policy_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "claim_amount" DOUBLE PRECISION NOT NULL,
    "incident_date" DATE NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Intimated',
    "settled_amount" DOUBLE PRECISION,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "insurance_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dependents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "relationship" TEXT NOT NULL,
    "date_of_birth" DATE,
    "is_dependent" BOOLEAN NOT NULL DEFAULT true,
    "is_nominee" BOOLEAN NOT NULL DEFAULT false,
    "nominee_share_percent" DOUBLE PRECISION,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dependents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "investment_declarations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "financial_year" TEXT NOT NULL,
    "section_80c" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "section_80d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "section_80g" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rent_paid_monthly" DOUBLE PRECISION,
    "is_metro_city" BOOLEAN NOT NULL DEFAULT false,
    "lta_claimed_amount" DOUBLE PRECISION,
    "status" TEXT NOT NULL DEFAULT 'Declared',
    "proof_file_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "investment_declarations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "perquisite_valuations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "financial_year" TEXT NOT NULL,
    "perquisite_type" TEXT NOT NULL,
    "valuation_amount" DOUBLE PRECISION NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "perquisite_valuations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "insurance_policies_tenant_id_idx" ON "insurance_policies"("tenant_id");

-- CreateIndex
CREATE INDEX "insurance_enrollments_tenant_id_idx" ON "insurance_enrollments"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "insurance_enrollments_policy_id_employee_id_key" ON "insurance_enrollments"("policy_id", "employee_id");

-- CreateIndex
CREATE INDEX "insurance_claims_tenant_id_idx" ON "insurance_claims"("tenant_id");

-- CreateIndex
CREATE INDEX "insurance_claims_tenant_id_employee_id_idx" ON "insurance_claims"("tenant_id", "employee_id");

-- CreateIndex
CREATE INDEX "dependents_tenant_id_idx" ON "dependents"("tenant_id");

-- CreateIndex
CREATE INDEX "dependents_tenant_id_employee_id_idx" ON "dependents"("tenant_id", "employee_id");

-- CreateIndex
CREATE INDEX "investment_declarations_tenant_id_idx" ON "investment_declarations"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "investment_declarations_tenant_id_employee_id_financial_yea_key" ON "investment_declarations"("tenant_id", "employee_id", "financial_year");

-- CreateIndex
CREATE INDEX "perquisite_valuations_tenant_id_idx" ON "perquisite_valuations"("tenant_id");

-- CreateIndex
CREATE INDEX "perquisite_valuations_tenant_id_employee_id_financial_year_idx" ON "perquisite_valuations"("tenant_id", "employee_id", "financial_year");

-- AddForeignKey
ALTER TABLE "insurance_policies" ADD CONSTRAINT "insurance_policies_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insurance_enrollments" ADD CONSTRAINT "insurance_enrollments_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "insurance_policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insurance_enrollments" ADD CONSTRAINT "insurance_enrollments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insurance_enrollments" ADD CONSTRAINT "insurance_enrollments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insurance_claims" ADD CONSTRAINT "insurance_claims_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "insurance_policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insurance_claims" ADD CONSTRAINT "insurance_claims_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insurance_claims" ADD CONSTRAINT "insurance_claims_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dependents" ADD CONSTRAINT "dependents_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dependents" ADD CONSTRAINT "dependents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_declarations" ADD CONSTRAINT "investment_declarations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_declarations" ADD CONSTRAINT "investment_declarations_proof_file_id_fkey" FOREIGN KEY ("proof_file_id") REFERENCES "stored_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_declarations" ADD CONSTRAINT "investment_declarations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "perquisite_valuations" ADD CONSTRAINT "perquisite_valuations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "perquisite_valuations" ADD CONSTRAINT "perquisite_valuations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "insurance_policies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "insurance_policies" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "insurance_policies"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "insurance_enrollments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "insurance_enrollments" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "insurance_enrollments"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "insurance_claims" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "insurance_claims" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "insurance_claims"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "dependents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "dependents" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "dependents"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "investment_declarations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "investment_declarations" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "investment_declarations"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "perquisite_valuations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "perquisite_valuations" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "perquisite_valuations"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
