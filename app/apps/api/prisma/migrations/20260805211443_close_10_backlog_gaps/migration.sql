-- CreateTable
CREATE TABLE "talent_pool_tags" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "candidate_id" UUID NOT NULL,
    "tag" TEXT NOT NULL,
    "added_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "talent_pool_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_definitions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "form_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_field_placements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "form_definition_id" UUID NOT NULL,
    "custom_field_definition_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "section_label" TEXT,
    "is_required_override" BOOLEAN,

    CONSTRAINT "form_field_placements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "master_data_sets" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "master_data_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "master_data_options" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "master_data_set_id" UUID NOT NULL,
    "value" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "master_data_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "locales" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "locales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "translation_strings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "locale_id" UUID NOT NULL,
    "namespace" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "translation_strings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agency_placements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "external_worker_id" UUID NOT NULL,
    "placement_fee" DOUBLE PRECISION NOT NULL,
    "placement_date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agency_placements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contractor_contracts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "external_worker_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "renewal_number" INTEGER NOT NULL DEFAULT 0,
    "previous_contract_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contractor_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "talent_pool_tags_tenant_id_candidate_id_idx" ON "talent_pool_tags"("tenant_id", "candidate_id");

-- CreateIndex
CREATE INDEX "form_definitions_tenant_id_entity_type_idx" ON "form_definitions"("tenant_id", "entity_type");

-- CreateIndex
CREATE INDEX "form_field_placements_tenant_id_form_definition_id_idx" ON "form_field_placements"("tenant_id", "form_definition_id");

-- CreateIndex
CREATE UNIQUE INDEX "form_field_placements_form_definition_id_custom_field_defin_key" ON "form_field_placements"("form_definition_id", "custom_field_definition_id");

-- CreateIndex
CREATE INDEX "master_data_sets_tenant_id_idx" ON "master_data_sets"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "master_data_sets_tenant_id_key_key" ON "master_data_sets"("tenant_id", "key");

-- CreateIndex
CREATE INDEX "master_data_options_tenant_id_master_data_set_id_idx" ON "master_data_options"("tenant_id", "master_data_set_id");

-- CreateIndex
CREATE UNIQUE INDEX "master_data_options_master_data_set_id_value_key" ON "master_data_options"("master_data_set_id", "value");

-- CreateIndex
CREATE INDEX "locales_tenant_id_idx" ON "locales"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "locales_tenant_id_code_key" ON "locales"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "translation_strings_tenant_id_idx" ON "translation_strings"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "translation_strings_tenant_id_locale_id_namespace_key_key" ON "translation_strings"("tenant_id", "locale_id", "namespace", "key");

-- CreateIndex
CREATE UNIQUE INDEX "agency_placements_external_worker_id_key" ON "agency_placements"("external_worker_id");

-- CreateIndex
CREATE INDEX "agency_placements_tenant_id_vendor_id_idx" ON "agency_placements"("tenant_id", "vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "contractor_contracts_previous_contract_id_key" ON "contractor_contracts"("previous_contract_id");

-- CreateIndex
CREATE INDEX "contractor_contracts_tenant_id_external_worker_id_idx" ON "contractor_contracts"("tenant_id", "external_worker_id");

-- AddForeignKey
ALTER TABLE "talent_pool_tags" ADD CONSTRAINT "talent_pool_tags_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "talent_pool_tags" ADD CONSTRAINT "talent_pool_tags_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_definitions" ADD CONSTRAINT "form_definitions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_field_placements" ADD CONSTRAINT "form_field_placements_form_definition_id_fkey" FOREIGN KEY ("form_definition_id") REFERENCES "form_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_field_placements" ADD CONSTRAINT "form_field_placements_custom_field_definition_id_fkey" FOREIGN KEY ("custom_field_definition_id") REFERENCES "custom_field_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_field_placements" ADD CONSTRAINT "form_field_placements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "master_data_sets" ADD CONSTRAINT "master_data_sets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "master_data_options" ADD CONSTRAINT "master_data_options_master_data_set_id_fkey" FOREIGN KEY ("master_data_set_id") REFERENCES "master_data_sets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "master_data_options" ADD CONSTRAINT "master_data_options_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "locales" ADD CONSTRAINT "locales_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "translation_strings" ADD CONSTRAINT "translation_strings_locale_id_fkey" FOREIGN KEY ("locale_id") REFERENCES "locales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "translation_strings" ADD CONSTRAINT "translation_strings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_placements" ADD CONSTRAINT "agency_placements_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_placements" ADD CONSTRAINT "agency_placements_external_worker_id_fkey" FOREIGN KEY ("external_worker_id") REFERENCES "external_workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_placements" ADD CONSTRAINT "agency_placements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_contracts" ADD CONSTRAINT "contractor_contracts_external_worker_id_fkey" FOREIGN KEY ("external_worker_id") REFERENCES "external_workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_contracts" ADD CONSTRAINT "contractor_contracts_previous_contract_id_fkey" FOREIGN KEY ("previous_contract_id") REFERENCES "contractor_contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_contracts" ADD CONSTRAINT "contractor_contracts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "talent_pool_tags" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "talent_pool_tags" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "talent_pool_tags"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "form_definitions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "form_definitions" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "form_definitions"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "form_field_placements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "form_field_placements" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "form_field_placements"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "master_data_sets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "master_data_sets" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "master_data_sets"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "master_data_options" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "master_data_options" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "master_data_options"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "locales" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "locales" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "locales"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "translation_strings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "translation_strings" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "translation_strings"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "agency_placements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "agency_placements" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "agency_placements"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "contractor_contracts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contractor_contracts" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "contractor_contracts"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- "Search engine" catalog gap closure — generated tsvector + GIN index on
-- the 3 highest-traffic browse entities. Prisma doesn't model tsvector
-- natively, so these columns/indexes are raw SQL and are read/written only
-- via platform/search/search.repository.ts's $queryRaw calls, never through
-- the generated Prisma Client's typed API for these 3 tables' search_vector column.
ALTER TABLE "employees" ADD COLUMN "search_vector" tsvector
  GENERATED ALWAYS AS (to_tsvector('english', coalesce("legal_name", '') || ' ' || coalesce("employee_code", ''))) STORED;
CREATE INDEX "employees_search_vector_idx" ON "employees" USING GIN ("search_vector");

ALTER TABLE "departments" ADD COLUMN "search_vector" tsvector
  GENERATED ALWAYS AS (to_tsvector('english', coalesce("name", '') || ' ' || coalesce("code", ''))) STORED;
CREATE INDEX "departments_search_vector_idx" ON "departments" USING GIN ("search_vector");

ALTER TABLE "announcements" ADD COLUMN "search_vector" tsvector
  GENERATED ALWAYS AS (to_tsvector('english', coalesce("title", '') || ' ' || coalesce("body", ''))) STORED;
CREATE INDEX "announcements_search_vector_idx" ON "announcements" USING GIN ("search_vector");
