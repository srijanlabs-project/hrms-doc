-- DropIndex
DROP INDEX "payroll_runs_tenant_id_period_year_period_month_key";

-- AlterTable
ALTER TABLE "employee_documents" ADD COLUMN     "review_note" TEXT,
ADD COLUMN     "verified_at" TIMESTAMPTZ(6),
ADD COLUMN     "verified_by_user_id" UUID;

-- AlterTable
ALTER TABLE "leave_requests" ADD COLUMN     "half_day_portion" TEXT,
ADD COLUMN     "lwp_days" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "payroll_runs" ADD COLUMN     "run_type" TEXT NOT NULL DEFAULT 'Regular';

-- CreateTable
CREATE TABLE "permission_definitions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permission_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_definitions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_system_role" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_definition_permissions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_definition_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "permission_definitions_tenant_id_idx" ON "permission_definitions"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "permission_definitions_tenant_id_code_key" ON "permission_definitions"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "role_definitions_tenant_id_idx" ON "role_definitions"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_definitions_tenant_id_code_key" ON "role_definitions"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "role_definition_permissions_tenant_id_idx" ON "role_definition_permissions"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_definition_permissions_role_id_permission_id_key" ON "role_definition_permissions"("role_id", "permission_id");

-- CreateIndex
CREATE INDEX "payroll_runs_tenant_id_period_year_period_month_idx" ON "payroll_runs"("tenant_id", "period_year", "period_month");

-- AddForeignKey
ALTER TABLE "permission_definitions" ADD CONSTRAINT "permission_definitions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_definitions" ADD CONSTRAINT "role_definitions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_definition_permissions" ADD CONSTRAINT "role_definition_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_definition_permissions" ADD CONSTRAINT "role_definition_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permission_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_definition_permissions" ADD CONSTRAINT "role_definition_permissions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "permission_definitions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "permission_definitions" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "permission_definitions"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "role_definitions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "role_definitions" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "role_definitions"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "role_definition_permissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "role_definition_permissions" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "role_definition_permissions"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
