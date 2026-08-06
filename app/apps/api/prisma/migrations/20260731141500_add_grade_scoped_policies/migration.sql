-- DropForeignKey
-- These two compound FKs against leave_policies(tenant_id, leave_type) become
-- illegal once a leave_type can have multiple policy rows (one per scope).
-- leave_type stays as a plain column on both tables; LeavePolicyRepository.findEffective()
-- is now the service-layer equivalent of what the FK used to guarantee.
ALTER TABLE "leave_ledger_entries" DROP CONSTRAINT "leave_ledger_entries_tenant_id_leave_type_fkey";

-- DropForeignKey
ALTER TABLE "leave_encashment_requests" DROP CONSTRAINT "leave_encashment_requests_tenant_id_leave_type_fkey";

-- DropIndex
DROP INDEX "leave_policies_tenant_id_leave_type_key";

-- AlterTable
ALTER TABLE "leave_policies" ADD COLUMN "scope" TEXT NOT NULL DEFAULT 'Tenant',
ADD COLUMN     "scope_id" UUID;

-- AlterTable
ALTER TABLE "per_diem_policies" ADD COLUMN "scope" TEXT NOT NULL DEFAULT 'Tenant',
ADD COLUMN     "scope_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "leave_policies_tenant_id_leave_type_scope_scope_id_key" ON "leave_policies"("tenant_id", "leave_type", "scope", "scope_id");

-- CreateIndex
CREATE INDEX "leave_policies_tenant_id_leave_type_scope_scope_id_idx" ON "leave_policies"("tenant_id", "leave_type", "scope", "scope_id");

-- CreateIndex
CREATE INDEX "per_diem_policies_tenant_id_category_scope_scope_id_idx" ON "per_diem_policies"("tenant_id", "category", "scope", "scope_id");
