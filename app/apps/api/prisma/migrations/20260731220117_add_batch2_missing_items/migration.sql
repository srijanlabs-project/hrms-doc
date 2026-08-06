-- CreateTable
CREATE TABLE "channel_message_logs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "channel" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Sent',
    "provider_name" TEXT NOT NULL DEFAULT 'console',
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "channel_message_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_qr_tokens" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_qr_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manpower_plans" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "period_year" INTEGER NOT NULL,
    "approved_headcount" INTEGER NOT NULL,
    "filled_headcount" INTEGER NOT NULL DEFAULT 0,
    "justification" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "manpower_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "release_records" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "environment" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Deployed',
    "notes" TEXT,
    "deployed_by_user_id" UUID,
    "deployed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "release_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_brandings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "logo_file_id" UUID,
    "favicon_file_id" UUID,
    "primary_color" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_brandings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ppe_issuances" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "ppe_type" TEXT NOT NULL,
    "issued_at" DATE NOT NULL,
    "expires_at" DATE,
    "condition" TEXT NOT NULL DEFAULT 'Good',
    "returned_at" DATE,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ppe_issuances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "channel_message_logs_tenant_id_idx" ON "channel_message_logs"("tenant_id");

-- CreateIndex
CREATE INDEX "channel_message_logs_tenant_id_channel_idx" ON "channel_message_logs"("tenant_id", "channel");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_qr_tokens_token_key" ON "attendance_qr_tokens"("token");

-- CreateIndex
CREATE INDEX "attendance_qr_tokens_tenant_id_idx" ON "attendance_qr_tokens"("tenant_id");

-- CreateIndex
CREATE INDEX "manpower_plans_tenant_id_idx" ON "manpower_plans"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "manpower_plans_tenant_id_department_id_period_year_key" ON "manpower_plans"("tenant_id", "department_id", "period_year");

-- CreateIndex
CREATE INDEX "release_records_tenant_id_idx" ON "release_records"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_brandings_tenant_id_key" ON "tenant_brandings"("tenant_id");

-- CreateIndex
CREATE INDEX "ppe_issuances_tenant_id_idx" ON "ppe_issuances"("tenant_id");

-- CreateIndex
CREATE INDEX "ppe_issuances_tenant_id_employee_id_idx" ON "ppe_issuances"("tenant_id", "employee_id");

-- AddForeignKey
ALTER TABLE "channel_message_logs" ADD CONSTRAINT "channel_message_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_qr_tokens" ADD CONSTRAINT "attendance_qr_tokens_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manpower_plans" ADD CONSTRAINT "manpower_plans_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manpower_plans" ADD CONSTRAINT "manpower_plans_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "release_records" ADD CONSTRAINT "release_records_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_brandings" ADD CONSTRAINT "tenant_brandings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_brandings" ADD CONSTRAINT "tenant_brandings_logo_file_id_fkey" FOREIGN KEY ("logo_file_id") REFERENCES "stored_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_brandings" ADD CONSTRAINT "tenant_brandings_favicon_file_id_fkey" FOREIGN KEY ("favicon_file_id") REFERENCES "stored_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ppe_issuances" ADD CONSTRAINT "ppe_issuances_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ppe_issuances" ADD CONSTRAINT "ppe_issuances_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "channel_message_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "channel_message_logs" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "channel_message_logs";
CREATE POLICY tenant_isolation ON "channel_message_logs"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- RowLevelSecurity
ALTER TABLE "attendance_qr_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "attendance_qr_tokens" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "attendance_qr_tokens";
CREATE POLICY tenant_isolation ON "attendance_qr_tokens"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- RowLevelSecurity
ALTER TABLE "manpower_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "manpower_plans" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "manpower_plans";
CREATE POLICY tenant_isolation ON "manpower_plans"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- RowLevelSecurity
ALTER TABLE "release_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "release_records" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "release_records";
CREATE POLICY tenant_isolation ON "release_records"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- RowLevelSecurity
ALTER TABLE "tenant_brandings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_brandings" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tenant_brandings";
CREATE POLICY tenant_isolation ON "tenant_brandings"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- RowLevelSecurity
ALTER TABLE "ppe_issuances" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ppe_issuances" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ppe_issuances";
CREATE POLICY tenant_isolation ON "ppe_issuances"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
