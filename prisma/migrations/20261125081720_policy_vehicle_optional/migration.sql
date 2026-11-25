-- DropForeignKey
ALTER TABLE "policies" DROP CONSTRAINT "policies_vehicle_id_fkey";

-- AlterTable
ALTER TABLE "policies" ALTER COLUMN "vehicle_id" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
