-- CreateEnum
CREATE TYPE "RenewalStatus" AS ENUM ('follow_up', 'promised', 'renewed', 'lost', 'other');

-- CreateEnum
CREATE TYPE "DealStatus" AS ENUM ('in_stock', 'sold');

-- CreateEnum
CREATE TYPE "PolicyType" AS ENUM ('New', 'Rollover');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mobile" TEXT,
    "alt_mobile" TEXT,
    "email" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" UUID NOT NULL,
    "reg_no" TEXT,
    "make_model" TEXT,
    "reg_year" INTEGER,
    "fuel" TEXT,
    "cc_gvw" TEXT,
    "seating" INTEGER,
    "engine_no" TEXT,
    "chassis_no" TEXT,
    "kind" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policies" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "renewal_of" UUID,
    "policy_type" "PolicyType",
    "lob" TEXT,
    "insurer" TEXT,
    "product" TEXT,
    "sub_product" TEXT,
    "policy_no" TEXT,
    "proposal_no" TEXT,
    "login_date" DATE,
    "issuance_date" DATE,
    "start_date" DATE,
    "end_date" DATE,
    "due_date" DATE,
    "net_premium" DECIMAL(12,2),
    "gst_amt" DECIMAL(12,2),
    "gross_premium" DECIMAL(12,2),
    "sum_assured" DECIMAL(12,2),
    "od_premium" DECIMAL(12,2),
    "tp_premium" DECIMAL(12,2),
    "ncb_percent" INTEGER,
    "commission_based_on" TEXT,
    "credited_premium" DECIMAL(12,2),
    "payment_mode" TEXT,
    "premium_payment_mode" TEXT,
    "premium_payment_term" INTEGER,
    "policy_term" INTEGER,
    "associate_code" TEXT,
    "associate_name" TEXT,
    "rm_sa_name" TEXT,
    "bm_name" TEXT,
    "policy_copy_status" TEXT,
    "issue_status" TEXT,
    "renewal_status" "RenewalStatus" NOT NULL DEFAULT 'follow_up',
    "notes" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_ups" (
    "id" UUID NOT NULL,
    "policy_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "note" TEXT,
    "outcome" TEXT,
    "next_reminder_date" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_deals" (
    "id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "status" "DealStatus" NOT NULL DEFAULT 'in_stock',
    "seller_client_id" UUID,
    "seller_name" TEXT,
    "seller_mobile" TEXT,
    "buy_date" DATE,
    "buy_price" DECIMAL(12,2),
    "buyer_client_id" UUID,
    "buyer_name" TEXT,
    "buyer_mobile" TEXT,
    "sell_date" DATE,
    "sell_price" DECIMAL(12,2),
    "notes" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_deals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deal_expenses" (
    "id" UUID NOT NULL,
    "deal_id" UUID NOT NULL,
    "date" DATE,
    "amount" DECIMAL(12,2) NOT NULL,
    "category" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deal_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachments" (
    "id" UUID NOT NULL,
    "deal_id" UUID,
    "policy_id" UUID,
    "path" TEXT NOT NULL,
    "thumb_path" TEXT,
    "mime" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "caption" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "clients_mobile_idx" ON "clients"("mobile");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_reg_no_key" ON "vehicles"("reg_no");

-- CreateIndex
CREATE UNIQUE INDEX "policies_policy_no_key" ON "policies"("policy_no");

-- CreateIndex
CREATE INDEX "policies_due_date_idx" ON "policies"("due_date");

-- CreateIndex
CREATE INDEX "policies_renewal_status_due_date_idx" ON "policies"("renewal_status", "due_date");

-- CreateIndex
CREATE INDEX "policies_client_id_idx" ON "policies"("client_id");

-- CreateIndex
CREATE INDEX "follow_ups_next_reminder_date_idx" ON "follow_ups"("next_reminder_date");

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_renewal_of_fkey" FOREIGN KEY ("renewal_of") REFERENCES "policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_deals" ADD CONSTRAINT "vehicle_deals_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_deals" ADD CONSTRAINT "vehicle_deals_seller_client_id_fkey" FOREIGN KEY ("seller_client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_deals" ADD CONSTRAINT "vehicle_deals_buyer_client_id_fkey" FOREIGN KEY ("buyer_client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_expenses" ADD CONSTRAINT "deal_expenses_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "vehicle_deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "vehicle_deals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
