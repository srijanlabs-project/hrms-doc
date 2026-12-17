-- Mobile phase 2: punch context columns, attendance regularization, field visits, notification preferences, resignation + asset requests.

-- AlterTable
ALTER TABLE "attendance_punches" ADD COLUMN "device_model" TEXT,
ADD COLUMN "os_version" TEXT,
ADD COLUMN "wifi_bssid" TEXT,
ADD COLUMN "wifi_ssid" TEXT,
ADD COLUMN "selfie_file_id" UUID,
ADD COLUMN "offline_captured_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "attendance_regularizations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "in_time" TEXT,
    "out_time" TEXT,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "approver_id" UUID,
    "decided_by_user_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "decision_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "attendance_regularizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "field_visits" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "client_name" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "notes" TEXT,
    "check_in_at" TIMESTAMPTZ(6) NOT NULL,
    "check_out_at" TIMESTAMPTZ(6),
    "in_latitude" DOUBLE PRECISION,
    "in_longitude" DOUBLE PRECISION,
    "in_accuracy_meters" DOUBLE PRECISION,
    "out_latitude" DOUBLE PRECISION,
    "out_longitude" DOUBLE PRECISION,
    "mock_location" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "field_visits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resignation_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "proposed_last_day" DATE NOT NULL,
    "notice_period_days" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "approver_id" UUID,
    "approved_last_day" DATE,
    "decided_by_user_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "decision_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "resignation_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "justification" TEXT,
    "assignment_id" UUID,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "approver_id" UUID,
    "decided_by_user_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "decision_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "asset_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_regularizations_tenant_id_employee_id_idx" ON "attendance_regularizations"("tenant_id", "employee_id");
CREATE INDEX "attendance_regularizations_tenant_id_approver_id_status_idx" ON "attendance_regularizations"("tenant_id", "approver_id", "status");
CREATE INDEX "field_visits_tenant_id_employee_id_check_in_at_idx" ON "field_visits"("tenant_id", "employee_id", "check_in_at");
CREATE INDEX "field_visits_tenant_id_check_in_at_idx" ON "field_visits"("tenant_id", "check_in_at");
CREATE UNIQUE INDEX "notification_preferences_tenant_id_user_id_category_key" ON "notification_preferences"("tenant_id", "user_id", "category");
CREATE INDEX "notification_preferences_tenant_id_user_id_idx" ON "notification_preferences"("tenant_id", "user_id");
CREATE INDEX "resignation_requests_tenant_id_employee_id_idx" ON "resignation_requests"("tenant_id", "employee_id");
CREATE INDEX "resignation_requests_tenant_id_approver_id_status_idx" ON "resignation_requests"("tenant_id", "approver_id", "status");
CREATE INDEX "asset_requests_tenant_id_employee_id_idx" ON "asset_requests"("tenant_id", "employee_id");
CREATE INDEX "asset_requests_tenant_id_approver_id_status_idx" ON "asset_requests"("tenant_id", "approver_id", "status");

-- Row-level security: attendance_regularizations
ALTER TABLE "attendance_regularizations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "attendance_regularizations" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "attendance_regularizations" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Row-level security: field_visits
ALTER TABLE "field_visits" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "field_visits" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "field_visits" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Row-level security: notification_preferences
ALTER TABLE "notification_preferences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notification_preferences" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "notification_preferences" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Row-level security: resignation_requests
ALTER TABLE "resignation_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "resignation_requests" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "resignation_requests" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Row-level security: asset_requests
ALTER TABLE "asset_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "asset_requests" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "asset_requests" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
