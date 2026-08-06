-- AlterTable
ALTER TABLE "employee_compensations" ADD COLUMN     "monthly_ctc" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "payroll_run_results" ADD COLUMN     "component_breakdown" JSONB;

-- CreateTable
CREATE TABLE "ctc_component_definitions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "calculation_basis" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "ctc_component_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_compensation_components" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "compensation_id" UUID NOT NULL,
    "component_definition_id" UUID NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_compensation_components_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ctc_component_definitions_tenant_id_idx" ON "ctc_component_definitions"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "ctc_component_definitions_tenant_id_code_key" ON "ctc_component_definitions"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "employee_compensation_components_tenant_id_idx" ON "employee_compensation_components"("tenant_id");

-- CreateIndex
CREATE INDEX "employee_compensation_components_tenant_id_compensation_id_idx" ON "employee_compensation_components"("tenant_id", "compensation_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_compensation_components_compensation_id_component__key" ON "employee_compensation_components"("compensation_id", "component_definition_id");

-- AddForeignKey
ALTER TABLE "ctc_component_definitions" ADD CONSTRAINT "ctc_component_definitions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_compensation_components" ADD CONSTRAINT "employee_compensation_components_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_compensation_components" ADD CONSTRAINT "employee_compensation_components_compensation_id_fkey" FOREIGN KEY ("compensation_id") REFERENCES "employee_compensations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_compensation_components" ADD CONSTRAINT "employee_compensation_components_component_definition_id_fkey" FOREIGN KEY ("component_definition_id") REFERENCES "ctc_component_definitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "approval_matrix_rules_tenant_id_workflow_type_match_scope__idx" RENAME TO "approval_matrix_rules_tenant_id_workflow_type_match_scope_m_idx";

-- RowLevelSecurity
ALTER TABLE "ctc_component_definitions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ctc_component_definitions" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ctc_component_definitions";
CREATE POLICY tenant_isolation ON "ctc_component_definitions"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- RowLevelSecurity
ALTER TABLE "employee_compensation_components" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "employee_compensation_components" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "employee_compensation_components";
CREATE POLICY tenant_isolation ON "employee_compensation_components"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
