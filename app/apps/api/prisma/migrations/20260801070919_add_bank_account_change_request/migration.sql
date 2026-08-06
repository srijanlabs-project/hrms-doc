-- CreateTable
CREATE TABLE "bank_account_change_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "proposed_account_holder_name" TEXT NOT NULL,
    "proposed_account_number" TEXT NOT NULL,
    "proposed_ifsc_code" TEXT,
    "proposed_bank_name" TEXT NOT NULL,
    "proposed_branch_name" TEXT,
    "requested_by_user_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "decided_by_user_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "decision_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bank_account_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bank_account_change_requests_tenant_id_idx" ON "bank_account_change_requests"("tenant_id");

-- CreateIndex
CREATE INDEX "bank_account_change_requests_tenant_id_employee_id_idx" ON "bank_account_change_requests"("tenant_id", "employee_id");

-- AddForeignKey
ALTER TABLE "bank_account_change_requests" ADD CONSTRAINT "bank_account_change_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_account_change_requests" ADD CONSTRAINT "bank_account_change_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "bank_account_change_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bank_account_change_requests" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "bank_account_change_requests"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
