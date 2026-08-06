-- AlterTable
ALTER TABLE "employee_assignment_histories" ADD COLUMN     "expected_return_date" DATE,
ADD COLUMN     "host_entity_name" TEXT;

-- AlterTable
ALTER TABLE "employee_skills" ADD COLUMN     "target_proficiency_level" TEXT;

-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "worker_type_catalog_id" UUID;

-- AlterTable
ALTER TABLE "org_policies" ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "device_label" TEXT,
ADD COLUMN     "ip_address" TEXT,
ADD COLUMN     "user_agent" TEXT;

-- CreateTable
CREATE TABLE "screening_checklist_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "is_complete" BOOLEAN NOT NULL DEFAULT false,
    "completed_by_user_id" UUID,
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "screening_checklist_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statutory_licenses" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "license_type" TEXT NOT NULL,
    "registration_number" TEXT NOT NULL,
    "issuing_authority" TEXT NOT NULL,
    "jurisdiction" TEXT,
    "valid_from" DATE NOT NULL,
    "valid_until" DATE NOT NULL,
    "renewal_reminder_days" INTEGER NOT NULL DEFAULT 30,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "statutory_licenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worker_type_catalog" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_contingent" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "worker_type_catalog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policy_acknowledgments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "org_policy_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "acknowledged_name" TEXT NOT NULL,
    "acknowledged_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "policy_acknowledgments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fiscal_periods" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "fiscal_year" INTEGER NOT NULL,
    "period_type" TEXT NOT NULL,
    "period_label" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fiscal_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "metric_snapshots" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "captured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "request_count" INTEGER NOT NULL DEFAULT 0,
    "avg_latency_ms" DOUBLE PRECISION,

    CONSTRAINT "metric_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alert_rules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "threshold_value" DOUBLE PRECISION NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alert_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "emergency_incidents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Other',
    "location" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "reported_by_user_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Reported',
    "resolved_at" TIMESTAMPTZ(6),
    "resolution_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "emergency_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alumni_profiles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "last_designation_title" TEXT NOT NULL,
    "last_department_name" TEXT,
    "exit_date" DATE NOT NULL,
    "contact_email" TEXT NOT NULL,
    "rehire_eligible" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alumni_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restore_logs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "backup_snapshot_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "performed_by_user_id" UUID NOT NULL,
    "performed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rows_restored" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "restore_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "screening_checklist_items_tenant_id_idx" ON "screening_checklist_items"("tenant_id");

-- CreateIndex
CREATE INDEX "screening_checklist_items_tenant_id_application_id_idx" ON "screening_checklist_items"("tenant_id", "application_id");

-- CreateIndex
CREATE INDEX "statutory_licenses_tenant_id_idx" ON "statutory_licenses"("tenant_id");

-- CreateIndex
CREATE INDEX "statutory_licenses_tenant_id_license_type_idx" ON "statutory_licenses"("tenant_id", "license_type");

-- CreateIndex
CREATE INDEX "worker_type_catalog_tenant_id_idx" ON "worker_type_catalog"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "worker_type_catalog_tenant_id_code_key" ON "worker_type_catalog"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "policy_acknowledgments_tenant_id_idx" ON "policy_acknowledgments"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "policy_acknowledgments_tenant_id_org_policy_id_employee_id_key" ON "policy_acknowledgments"("tenant_id", "org_policy_id", "employee_id");

-- CreateIndex
CREATE INDEX "fiscal_periods_tenant_id_idx" ON "fiscal_periods"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "fiscal_periods_tenant_id_fiscal_year_period_type_key" ON "fiscal_periods"("tenant_id", "fiscal_year", "period_type");

-- CreateIndex
CREATE INDEX "metric_snapshots_tenant_id_idx" ON "metric_snapshots"("tenant_id");

-- CreateIndex
CREATE INDEX "metric_snapshots_tenant_id_captured_at_idx" ON "metric_snapshots"("tenant_id", "captured_at");

-- CreateIndex
CREATE INDEX "alert_rules_tenant_id_idx" ON "alert_rules"("tenant_id");

-- CreateIndex
CREATE INDEX "emergency_incidents_tenant_id_idx" ON "emergency_incidents"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "alumni_profiles_employee_id_key" ON "alumni_profiles"("employee_id");

-- CreateIndex
CREATE INDEX "alumni_profiles_tenant_id_idx" ON "alumni_profiles"("tenant_id");

-- CreateIndex
CREATE INDEX "restore_logs_tenant_id_idx" ON "restore_logs"("tenant_id");

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_worker_type_catalog_id_fkey" FOREIGN KEY ("worker_type_catalog_id") REFERENCES "worker_type_catalog"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "screening_checklist_items" ADD CONSTRAINT "screening_checklist_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "screening_checklist_items" ADD CONSTRAINT "screening_checklist_items_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statutory_licenses" ADD CONSTRAINT "statutory_licenses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_type_catalog" ADD CONSTRAINT "worker_type_catalog_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_acknowledgments" ADD CONSTRAINT "policy_acknowledgments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_acknowledgments" ADD CONSTRAINT "policy_acknowledgments_org_policy_id_fkey" FOREIGN KEY ("org_policy_id") REFERENCES "org_policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_acknowledgments" ADD CONSTRAINT "policy_acknowledgments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiscal_periods" ADD CONSTRAINT "fiscal_periods_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "metric_snapshots" ADD CONSTRAINT "metric_snapshots_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_incidents" ADD CONSTRAINT "emergency_incidents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_profiles" ADD CONSTRAINT "alumni_profiles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_profiles" ADD CONSTRAINT "alumni_profiles_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restore_logs" ADD CONSTRAINT "restore_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-Level Security for batch 8 (tasks #91-107) new tenant-scoped tables
ALTER TABLE "screening_checklist_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "screening_checklist_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "screening_checklist_items"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "statutory_licenses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "statutory_licenses" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "statutory_licenses"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "worker_type_catalog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "worker_type_catalog" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "worker_type_catalog"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "policy_acknowledgments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "policy_acknowledgments" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "policy_acknowledgments"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "fiscal_periods" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fiscal_periods" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "fiscal_periods"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "metric_snapshots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "metric_snapshots" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "metric_snapshots"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "alert_rules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "alert_rules" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "alert_rules"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "emergency_incidents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "emergency_incidents" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "emergency_incidents"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "alumni_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "alumni_profiles" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "alumni_profiles"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "restore_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "restore_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "restore_logs"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
