/*
  Warnings:

  - You are about to drop the `emergency_incidents` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "emergency_incidents" DROP CONSTRAINT "emergency_incidents_tenant_id_fkey";

-- DropTable
DROP TABLE "emergency_incidents";
