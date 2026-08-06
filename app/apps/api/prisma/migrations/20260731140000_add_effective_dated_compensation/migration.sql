-- DropIndex
-- employeeId is no longer unique: EmployeeCompensation becomes an effective-dated
-- history table (effectiveTo = null means the current row), following the same
-- convention as employee_rotation_assignments.
DROP INDEX "employee_compensations_employee_id_key";

-- AlterTable
ALTER TABLE "employee_compensations" ADD COLUMN "effective_to" DATE;

-- CreateIndex
CREATE INDEX "employee_compensations_tenant_id_employee_id_effective_to_idx" ON "employee_compensations"("tenant_id", "employee_id", "effective_to");
