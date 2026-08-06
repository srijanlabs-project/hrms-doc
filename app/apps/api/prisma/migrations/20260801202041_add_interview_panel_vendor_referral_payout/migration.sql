-- AlterTable
ALTER TABLE "candidates" ADD COLUMN     "diversity_tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "vendor_id" UUID;

-- CreateTable
CREATE TABLE "recruitment_vendors" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "contact_person" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "commission_percent" DOUBLE PRECISION,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "recruitment_vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referral_payouts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "candidate_id" UUID NOT NULL,
    "referred_by_employee_id" UUID NOT NULL,
    "bonus_amount" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "paid_at" TIMESTAMPTZ(6),
    "paid_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referral_payouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interview_panelists" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "interview_round_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "recommendation" TEXT,
    "comments" TEXT,
    "submittedAt" TIMESTAMP(3),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "interview_panelists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competency_scores" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "panelist_id" UUID NOT NULL,
    "competency_name" TEXT NOT NULL,
    "score" INTEGER NOT NULL,

    CONSTRAINT "competency_scores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "recruitment_vendors_tenant_id_idx" ON "recruitment_vendors"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "referral_payouts_candidate_id_key" ON "referral_payouts"("candidate_id");

-- CreateIndex
CREATE INDEX "referral_payouts_tenant_id_idx" ON "referral_payouts"("tenant_id");

-- CreateIndex
CREATE INDEX "interview_panelists_tenant_id_idx" ON "interview_panelists"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "interview_panelists_interview_round_id_employee_id_key" ON "interview_panelists"("interview_round_id", "employee_id");

-- CreateIndex
CREATE INDEX "competency_scores_tenant_id_idx" ON "competency_scores"("tenant_id");

-- AddForeignKey
ALTER TABLE "candidates" ADD CONSTRAINT "candidates_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "recruitment_vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recruitment_vendors" ADD CONSTRAINT "recruitment_vendors_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_payouts" ADD CONSTRAINT "referral_payouts_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_payouts" ADD CONSTRAINT "referral_payouts_referred_by_employee_id_fkey" FOREIGN KEY ("referred_by_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_payouts" ADD CONSTRAINT "referral_payouts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_panelists" ADD CONSTRAINT "interview_panelists_interview_round_id_fkey" FOREIGN KEY ("interview_round_id") REFERENCES "interview_rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_panelists" ADD CONSTRAINT "interview_panelists_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_panelists" ADD CONSTRAINT "interview_panelists_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency_scores" ADD CONSTRAINT "competency_scores_panelist_id_fkey" FOREIGN KEY ("panelist_id") REFERENCES "interview_panelists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency_scores" ADD CONSTRAINT "competency_scores_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "recruitment_vendors" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "recruitment_vendors" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "recruitment_vendors"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "referral_payouts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "referral_payouts" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "referral_payouts"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "interview_panelists" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "interview_panelists" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "interview_panelists"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "competency_scores" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "competency_scores" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "competency_scores"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
