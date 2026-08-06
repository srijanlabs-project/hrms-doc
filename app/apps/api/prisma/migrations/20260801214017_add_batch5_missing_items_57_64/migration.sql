-- AlterTable
ALTER TABLE "fnf_cases" ADD COLUMN     "leave_encashment_exempt" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "leave_encashment_taxable" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "leave_policies" ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "vendors" ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'Vendor',
ADD COLUMN     "commission_percent" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "life_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "event_date" DATE NOT NULL,
    "window_closes_at" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "life_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "benefits_enrollment_windows" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "opens_at" DATE NOT NULL,
    "closes_at" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "benefits_enrollment_windows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identity_document_change_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "identity_document_id" UUID NOT NULL,
    "proposed_document_number" TEXT NOT NULL,
    "requested_by_user_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "decided_by_user_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "decision_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "identity_document_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_signatures" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_document_id" UUID NOT NULL,
    "signed_by_employee_id" UUID NOT NULL,
    "typed_full_name" TEXT NOT NULL,
    "signed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_signatures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "life_events_tenant_id_idx" ON "life_events"("tenant_id");

-- CreateIndex
CREATE INDEX "life_events_tenant_id_employee_id_idx" ON "life_events"("tenant_id", "employee_id");

-- CreateIndex
CREATE INDEX "benefits_enrollment_windows_tenant_id_idx" ON "benefits_enrollment_windows"("tenant_id");

-- CreateIndex
CREATE INDEX "identity_document_change_requests_tenant_id_idx" ON "identity_document_change_requests"("tenant_id");

-- CreateIndex
CREATE INDEX "identity_document_change_requests_tenant_id_employee_id_idx" ON "identity_document_change_requests"("tenant_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_signatures_employee_document_id_key" ON "document_signatures"("employee_document_id");

-- CreateIndex
CREATE INDEX "document_signatures_tenant_id_idx" ON "document_signatures"("tenant_id");

-- AddForeignKey
ALTER TABLE "life_events" ADD CONSTRAINT "life_events_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "life_events" ADD CONSTRAINT "life_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "benefits_enrollment_windows" ADD CONSTRAINT "benefits_enrollment_windows_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity_document_change_requests" ADD CONSTRAINT "identity_document_change_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity_document_change_requests" ADD CONSTRAINT "identity_document_change_requests_identity_document_id_fkey" FOREIGN KEY ("identity_document_id") REFERENCES "identity_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity_document_change_requests" ADD CONSTRAINT "identity_document_change_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_signatures" ADD CONSTRAINT "document_signatures_employee_document_id_fkey" FOREIGN KEY ("employee_document_id") REFERENCES "employee_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_signatures" ADD CONSTRAINT "document_signatures_signed_by_employee_id_fkey" FOREIGN KEY ("signed_by_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_signatures" ADD CONSTRAINT "document_signatures_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "life_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "life_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "life_events"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "benefits_enrollment_windows" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "benefits_enrollment_windows" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "benefits_enrollment_windows"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "identity_document_change_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "identity_document_change_requests" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "identity_document_change_requests"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "document_signatures" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "document_signatures" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "document_signatures"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
