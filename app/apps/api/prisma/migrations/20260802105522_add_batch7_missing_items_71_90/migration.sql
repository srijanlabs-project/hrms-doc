-- AlterTable
ALTER TABLE "candidate_assessments" ADD COLUMN     "auto_scored" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "started_at" TIMESTAMPTZ(6),
ADD COLUMN     "submitted_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "employee_documents" ADD COLUMN     "access_tier" TEXT NOT NULL DEFAULT 'Standard';

-- AlterTable
ALTER TABLE "expense_claims" ADD COLUMN     "reimbursement_batch_id" UUID;

-- AlterTable
ALTER TABLE "insurance_claims" ADD COLUMN     "tpa_id" UUID;

-- AlterTable
ALTER TABLE "leave_ledger_entries" ADD COLUMN     "period_label" TEXT;

-- AlterTable
ALTER TABLE "leave_policies" ADD COLUMN     "accrual_days_per_period" DOUBLE PRECISION,
ADD COLUMN     "accrual_frequency" TEXT;

-- AlterTable
ALTER TABLE "onboarding_tasks" ADD COLUMN     "phase" TEXT NOT NULL DEFAULT 'Onboarding';

-- AlterTable
ALTER TABLE "per_diem_policies" ADD COLUMN     "city_tier" TEXT;

-- AlterTable
ALTER TABLE "requisitions" ADD COLUMN     "assessment_passing_score" INTEGER,
ADD COLUMN     "assessment_time_limit_minutes" INTEGER;

-- CreateTable
CREATE TABLE "abac_rules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "attribute" TEXT NOT NULL,
    "operator" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "effect" TEXT NOT NULL DEFAULT 'Allow',
    "is_system_rule" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "abac_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recruitment_assessment_questions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "requisition_id" UUID NOT NULL,
    "question_text" TEXT NOT NULL,
    "options" TEXT[],
    "correct_option_index" INTEGER NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recruitment_assessment_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tpa_providers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "contact_person" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tpa_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_reimbursement_batches" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "period_label" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "total_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "claim_count" INTEGER NOT NULL DEFAULT 0,
    "processed_at" TIMESTAMPTZ(6),
    "paid_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "expense_reimbursement_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corporate_cards" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "card_last_four" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "corporate_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corporate_card_transactions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "transaction_date" DATE NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "merchant" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Unmatched',
    "matched_expense_claim_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "corporate_card_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legal_holds" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_document_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "placed_by_user_id" UUID NOT NULL,
    "placed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "released_at" TIMESTAMPTZ(6),

    CONSTRAINT "legal_holds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disaster_recovery_plans" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "rpo_hours" INTEGER NOT NULL,
    "rto_hours" INTEGER NOT NULL,
    "runbook_notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "last_tested_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "disaster_recovery_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_field_definitions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "field_key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "field_type" TEXT NOT NULL,
    "options" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "custom_field_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_field_values" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "definition_id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "value" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "custom_field_values_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "abac_rules_tenant_id_idx" ON "abac_rules"("tenant_id");

-- CreateIndex
CREATE INDEX "recruitment_assessment_questions_tenant_id_idx" ON "recruitment_assessment_questions"("tenant_id");

-- CreateIndex
CREATE INDEX "recruitment_assessment_questions_tenant_id_requisition_id_idx" ON "recruitment_assessment_questions"("tenant_id", "requisition_id");

-- CreateIndex
CREATE INDEX "tpa_providers_tenant_id_idx" ON "tpa_providers"("tenant_id");

-- CreateIndex
CREATE INDEX "expense_reimbursement_batches_tenant_id_idx" ON "expense_reimbursement_batches"("tenant_id");

-- CreateIndex
CREATE INDEX "corporate_cards_tenant_id_idx" ON "corporate_cards"("tenant_id");

-- CreateIndex
CREATE INDEX "corporate_cards_tenant_id_employee_id_idx" ON "corporate_cards"("tenant_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "corporate_card_transactions_matched_expense_claim_id_key" ON "corporate_card_transactions"("matched_expense_claim_id");

-- CreateIndex
CREATE INDEX "corporate_card_transactions_tenant_id_idx" ON "corporate_card_transactions"("tenant_id");

-- CreateIndex
CREATE INDEX "corporate_card_transactions_tenant_id_card_id_idx" ON "corporate_card_transactions"("tenant_id", "card_id");

-- CreateIndex
CREATE UNIQUE INDEX "legal_holds_employee_document_id_key" ON "legal_holds"("employee_document_id");

-- CreateIndex
CREATE INDEX "legal_holds_tenant_id_idx" ON "legal_holds"("tenant_id");

-- CreateIndex
CREATE INDEX "disaster_recovery_plans_tenant_id_idx" ON "disaster_recovery_plans"("tenant_id");

-- CreateIndex
CREATE INDEX "custom_field_definitions_tenant_id_idx" ON "custom_field_definitions"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "custom_field_definitions_tenant_id_entity_type_field_key_key" ON "custom_field_definitions"("tenant_id", "entity_type", "field_key");

-- CreateIndex
CREATE INDEX "custom_field_values_tenant_id_idx" ON "custom_field_values"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "custom_field_values_definition_id_record_id_key" ON "custom_field_values"("definition_id", "record_id");

-- CreateIndex
CREATE INDEX "expense_claims_tenant_id_reimbursement_batch_id_idx" ON "expense_claims"("tenant_id", "reimbursement_batch_id");

-- AddForeignKey
ALTER TABLE "abac_rules" ADD CONSTRAINT "abac_rules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recruitment_assessment_questions" ADD CONSTRAINT "recruitment_assessment_questions_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recruitment_assessment_questions" ADD CONSTRAINT "recruitment_assessment_questions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insurance_claims" ADD CONSTRAINT "insurance_claims_tpa_id_fkey" FOREIGN KEY ("tpa_id") REFERENCES "tpa_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tpa_providers" ADD CONSTRAINT "tpa_providers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_claims" ADD CONSTRAINT "expense_claims_reimbursement_batch_id_fkey" FOREIGN KEY ("reimbursement_batch_id") REFERENCES "expense_reimbursement_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_reimbursement_batches" ADD CONSTRAINT "expense_reimbursement_batches_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_cards" ADD CONSTRAINT "corporate_cards_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_cards" ADD CONSTRAINT "corporate_cards_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_card_transactions" ADD CONSTRAINT "corporate_card_transactions_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "corporate_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_card_transactions" ADD CONSTRAINT "corporate_card_transactions_matched_expense_claim_id_fkey" FOREIGN KEY ("matched_expense_claim_id") REFERENCES "expense_claims"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_card_transactions" ADD CONSTRAINT "corporate_card_transactions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legal_holds" ADD CONSTRAINT "legal_holds_employee_document_id_fkey" FOREIGN KEY ("employee_document_id") REFERENCES "employee_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legal_holds" ADD CONSTRAINT "legal_holds_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disaster_recovery_plans" ADD CONSTRAINT "disaster_recovery_plans_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_field_definitions" ADD CONSTRAINT "custom_field_definitions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_field_values" ADD CONSTRAINT "custom_field_values_definition_id_fkey" FOREIGN KEY ("definition_id") REFERENCES "custom_field_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_field_values" ADD CONSTRAINT "custom_field_values_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "abac_rules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "abac_rules" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "abac_rules"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "recruitment_assessment_questions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "recruitment_assessment_questions" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "recruitment_assessment_questions"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "tpa_providers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tpa_providers" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "tpa_providers"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "expense_reimbursement_batches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "expense_reimbursement_batches" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "expense_reimbursement_batches"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "corporate_cards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "corporate_cards" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "corporate_cards"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "corporate_card_transactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "corporate_card_transactions" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "corporate_card_transactions"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "legal_holds" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "legal_holds" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "legal_holds"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "disaster_recovery_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "disaster_recovery_plans" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "disaster_recovery_plans"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "custom_field_definitions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "custom_field_definitions" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "custom_field_definitions"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "custom_field_values" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "custom_field_values" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "custom_field_values"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
