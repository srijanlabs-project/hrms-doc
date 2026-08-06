-- AlterTable
ALTER TABLE "travel_itinerary_segments" ADD COLUMN     "hotel_star_rating" INTEGER,
ADD COLUMN     "travel_class" TEXT;

-- CreateTable
CREATE TABLE "expense_policies" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'Tenant',
    "scope_id" UUID,
    "max_travel_class" TEXT,
    "max_hotel_star_rating" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "expense_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_policy_category_caps" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "policy_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "max_amount" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "expense_policy_category_caps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expense_policies_tenant_id_idx" ON "expense_policies"("tenant_id");

-- CreateIndex
CREATE INDEX "expense_policies_tenant_id_scope_scope_id_idx" ON "expense_policies"("tenant_id", "scope", "scope_id");

-- CreateIndex
CREATE INDEX "expense_policy_category_caps_tenant_id_idx" ON "expense_policy_category_caps"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "expense_policy_category_caps_policy_id_category_key" ON "expense_policy_category_caps"("policy_id", "category");

-- AddForeignKey
ALTER TABLE "expense_policies" ADD CONSTRAINT "expense_policies_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_policy_category_caps" ADD CONSTRAINT "expense_policy_category_caps_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_policy_category_caps" ADD CONSTRAINT "expense_policy_category_caps_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "expense_policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "expense_policies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "expense_policies" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "expense_policies";
CREATE POLICY tenant_isolation ON "expense_policies"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- RowLevelSecurity
ALTER TABLE "expense_policy_category_caps" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "expense_policy_category_caps" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "expense_policy_category_caps";
CREATE POLICY tenant_isolation ON "expense_policy_category_caps"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
