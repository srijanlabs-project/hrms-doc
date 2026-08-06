-- CreateTable
CREATE TABLE "ctc_structure_templates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "grade_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ctc_structure_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ctc_structure_template_components" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "template_id" UUID NOT NULL,
    "component_definition_id" UUID NOT NULL,
    "basis" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ctc_structure_template_components_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ctc_structure_templates_tenant_id_idx" ON "ctc_structure_templates"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "ctc_structure_templates_tenant_id_grade_id_key" ON "ctc_structure_templates"("tenant_id", "grade_id");

-- CreateIndex
CREATE INDEX "ctc_structure_template_components_tenant_id_idx" ON "ctc_structure_template_components"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "ctc_structure_template_components_template_id_component_def_key" ON "ctc_structure_template_components"("template_id", "component_definition_id");

-- AddForeignKey
ALTER TABLE "ctc_structure_templates" ADD CONSTRAINT "ctc_structure_templates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ctc_structure_templates" ADD CONSTRAINT "ctc_structure_templates_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ctc_structure_template_components" ADD CONSTRAINT "ctc_structure_template_components_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ctc_structure_template_components" ADD CONSTRAINT "ctc_structure_template_components_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "ctc_structure_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ctc_structure_template_components" ADD CONSTRAINT "ctc_structure_template_components_component_definition_id_fkey" FOREIGN KEY ("component_definition_id") REFERENCES "ctc_component_definitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "ctc_structure_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ctc_structure_templates" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ctc_structure_templates";
CREATE POLICY tenant_isolation ON "ctc_structure_templates"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- RowLevelSecurity
ALTER TABLE "ctc_structure_template_components" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ctc_structure_template_components" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ctc_structure_template_components";
CREATE POLICY tenant_isolation ON "ctc_structure_template_components"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
