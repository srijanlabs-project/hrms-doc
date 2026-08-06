-- CreateTable
CREATE TABLE "approval_matrix_rules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "workflow_type" TEXT NOT NULL,
    "match_scope" TEXT NOT NULL DEFAULT 'Tenant',
    "match_scope_id" UUID,
    "min_amount" DOUBLE PRECISION,
    "max_amount" DOUBLE PRECISION,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "approval_matrix_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_matrix_steps" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "rule_id" UUID NOT NULL,
    "step_order" INTEGER NOT NULL,
    "step_type" TEXT NOT NULL,
    "role_name" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_matrix_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_instances" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "workflow_type" TEXT NOT NULL,
    "source_id" UUID NOT NULL,
    "rule_id" UUID,
    "current_step_order" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "approval_instances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_step_instances" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "instance_id" UUID NOT NULL,
    "step_order" INTEGER NOT NULL,
    "step_type" TEXT NOT NULL,
    "role_name" TEXT,
    "approver_employee_id" UUID,
    "approver_user_id" UUID,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "decided_by_user_id" UUID,
    "decision_note" TEXT,
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_step_instances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "approval_matrix_rules_tenant_id_idx" ON "approval_matrix_rules"("tenant_id");

-- CreateIndex
CREATE INDEX "approval_matrix_rules_tenant_id_workflow_type_match_scope__idx" ON "approval_matrix_rules"("tenant_id", "workflow_type", "match_scope", "match_scope_id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_matrix_steps_rule_id_step_order_key" ON "approval_matrix_steps"("rule_id", "step_order");

-- CreateIndex
CREATE INDEX "approval_matrix_steps_tenant_id_idx" ON "approval_matrix_steps"("tenant_id");

-- CreateIndex
CREATE INDEX "approval_instances_tenant_id_idx" ON "approval_instances"("tenant_id");

-- CreateIndex
CREATE INDEX "approval_instances_tenant_id_workflow_type_source_id_idx" ON "approval_instances"("tenant_id", "workflow_type", "source_id");

-- CreateIndex
CREATE INDEX "approval_step_instances_tenant_id_idx" ON "approval_step_instances"("tenant_id");

-- CreateIndex
CREATE INDEX "approval_step_instances_tenant_id_instance_id_step_order_idx" ON "approval_step_instances"("tenant_id", "instance_id", "step_order");

-- AddForeignKey
ALTER TABLE "approval_matrix_rules" ADD CONSTRAINT "approval_matrix_rules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_matrix_steps" ADD CONSTRAINT "approval_matrix_steps_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_matrix_steps" ADD CONSTRAINT "approval_matrix_steps_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "approval_matrix_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_instances" ADD CONSTRAINT "approval_instances_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_instances" ADD CONSTRAINT "approval_instances_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "approval_matrix_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_step_instances" ADD CONSTRAINT "approval_step_instances_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_step_instances" ADD CONSTRAINT "approval_step_instances_instance_id_fkey" FOREIGN KEY ("instance_id") REFERENCES "approval_instances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "approval_matrix_rules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "approval_matrix_rules" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "approval_matrix_rules";
CREATE POLICY tenant_isolation ON "approval_matrix_rules"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- RowLevelSecurity
ALTER TABLE "approval_matrix_steps" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "approval_matrix_steps" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "approval_matrix_steps";
CREATE POLICY tenant_isolation ON "approval_matrix_steps"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- RowLevelSecurity
ALTER TABLE "approval_instances" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "approval_instances" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "approval_instances";
CREATE POLICY tenant_isolation ON "approval_instances"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- RowLevelSecurity
ALTER TABLE "approval_step_instances" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "approval_step_instances" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "approval_step_instances";
CREATE POLICY tenant_isolation ON "approval_step_instances"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
