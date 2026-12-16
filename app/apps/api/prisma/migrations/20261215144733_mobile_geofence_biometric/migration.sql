/*
  Warnings:

  - You are about to drop the column `search_vector` on the `announcements` table. All the data in the column will be lost.
  - You are about to drop the column `search_vector` on the `departments` table. All the data in the column will be lost.
  - You are about to drop the column `search_vector` on the `employees` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "announcements_search_vector_idx";

-- DropIndex
DROP INDEX "departments_search_vector_idx";

-- DropIndex
DROP INDEX "employees_search_vector_idx";

-- AlterTable
ALTER TABLE "announcements" DROP COLUMN "search_vector";

-- AlterTable
ALTER TABLE "departments" DROP COLUMN "search_vector";

-- AlterTable
ALTER TABLE "employees" DROP COLUMN "search_vector";

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "client" TEXT NOT NULL DEFAULT 'web';

-- CreateTable
CREATE TABLE "mobile_devices" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "install_id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "device_name" TEXT,
    "os_version" TEXT,
    "app_version" TEXT,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mobile_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geo_fences" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "radius_meters" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "geo_fences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geo_fence_assignments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "geo_fence_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,

    CONSTRAINT "geo_fence_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geo_fence_exemptions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "geo_fence_exemptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_punches" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "punched_at" TIMESTAMPTZ(6) NOT NULL,
    "direction" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "accuracy_meters" DOUBLE PRECISION,
    "geo_fence_id" UUID,
    "within_fence" BOOLEAN,
    "distance_meters" DOUBLE PRECISION,
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "device_ref" TEXT,
    "verify_mode" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_punches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "biometric_devices" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "vendor" TEXT NOT NULL,
    "connection_mode" TEXT NOT NULL DEFAULT 'Push',
    "serial_number" TEXT,
    "geo_fence_id" UUID,
    "secret_hash" TEXT NOT NULL,
    "default_direction" TEXT NOT NULL DEFAULT 'Auto',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_event_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "biometric_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "biometric_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "employee_no" TEXT NOT NULL,
    "event_time" TIMESTAMPTZ(6) NOT NULL,
    "verify_mode" TEXT,
    "status" TEXT NOT NULL,
    "punch_id" UUID,
    "detail" TEXT,
    "raw" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "biometric_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mobile_devices_tenant_id_idx" ON "mobile_devices"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "mobile_devices_tenant_id_user_id_install_id_key" ON "mobile_devices"("tenant_id", "user_id", "install_id");

-- CreateIndex
CREATE INDEX "geo_fences_tenant_id_idx" ON "geo_fences"("tenant_id");

-- CreateIndex
CREATE INDEX "geo_fence_assignments_tenant_id_employee_id_idx" ON "geo_fence_assignments"("tenant_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "geo_fence_assignments_geo_fence_id_employee_id_key" ON "geo_fence_assignments"("geo_fence_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "geo_fence_exemptions_employee_id_key" ON "geo_fence_exemptions"("employee_id");

-- CreateIndex
CREATE INDEX "geo_fence_exemptions_tenant_id_idx" ON "geo_fence_exemptions"("tenant_id");

-- CreateIndex
CREATE INDEX "attendance_punches_tenant_id_employee_id_punched_at_idx" ON "attendance_punches"("tenant_id", "employee_id", "punched_at");

-- CreateIndex
CREATE INDEX "attendance_punches_tenant_id_punched_at_idx" ON "attendance_punches"("tenant_id", "punched_at");

-- CreateIndex
CREATE INDEX "biometric_devices_tenant_id_idx" ON "biometric_devices"("tenant_id");

-- CreateIndex
CREATE INDEX "biometric_events_tenant_id_created_at_idx" ON "biometric_events"("tenant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "biometric_events_device_id_employee_no_event_time_key" ON "biometric_events"("device_id", "employee_no", "event_time");

-- AddForeignKey
ALTER TABLE "mobile_devices" ADD CONSTRAINT "mobile_devices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_devices" ADD CONSTRAINT "mobile_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo_fences" ADD CONSTRAINT "geo_fences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo_fence_assignments" ADD CONSTRAINT "geo_fence_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo_fence_assignments" ADD CONSTRAINT "geo_fence_assignments_geo_fence_id_fkey" FOREIGN KEY ("geo_fence_id") REFERENCES "geo_fences"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo_fence_assignments" ADD CONSTRAINT "geo_fence_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo_fence_exemptions" ADD CONSTRAINT "geo_fence_exemptions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo_fence_exemptions" ADD CONSTRAINT "geo_fence_exemptions_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_geo_fence_id_fkey" FOREIGN KEY ("geo_fence_id") REFERENCES "geo_fences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "biometric_devices" ADD CONSTRAINT "biometric_devices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "biometric_devices" ADD CONSTRAINT "biometric_devices_geo_fence_id_fkey" FOREIGN KEY ("geo_fence_id") REFERENCES "geo_fences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "biometric_events" ADD CONSTRAINT "biometric_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "biometric_events" ADD CONSTRAINT "biometric_events_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "biometric_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security: mobile_devices
ALTER TABLE "mobile_devices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mobile_devices" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "mobile_devices" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Row-level security: geo_fences
ALTER TABLE "geo_fences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "geo_fences" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "geo_fences" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Row-level security: geo_fence_assignments
ALTER TABLE "geo_fence_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "geo_fence_assignments" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "geo_fence_assignments" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Row-level security: geo_fence_exemptions
ALTER TABLE "geo_fence_exemptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "geo_fence_exemptions" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "geo_fence_exemptions" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Row-level security: attendance_punches
ALTER TABLE "attendance_punches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "attendance_punches" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "attendance_punches" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Row-level security: biometric_devices
ALTER TABLE "biometric_devices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "biometric_devices" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "biometric_devices" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Row-level security: biometric_events
ALTER TABLE "biometric_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "biometric_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "biometric_events" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
