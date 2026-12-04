-- AlterTable
ALTER TABLE "policies" ADD COLUMN     "intermediary_name" TEXT,
ADD COLUMN     "ref_mobile" TEXT,
ADD COLUMN     "ref_name" TEXT;

-- AlterTable
ALTER TABLE "vehicles" ADD COLUMN     "make" TEXT,
ADD COLUMN     "model" TEXT,
ADD COLUMN     "reg_date" DATE,
ADD COLUMN     "variant" TEXT;
