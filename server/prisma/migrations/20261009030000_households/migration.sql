-- CreateTable
CREATE TABLE "households" (
    "id" UUID NOT NULL,
    "barangay_id" UUID NOT NULL,
    "household_no" TEXT NOT NULL,
    "purok" TEXT,
    "street" TEXT,
    "landmark" TEXT,
    "head_id" UUID,
    "dwelling_type" TEXT,
    "water_source" TEXT,
    "electricity_source" TEXT,
    "monthly_income_range" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "households_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "households_head_id_key" ON "households"("head_id");

-- CreateIndex
CREATE INDEX "households_barangay_id_purok_idx" ON "households"("barangay_id", "purok");

-- CreateIndex
CREATE UNIQUE INDEX "households_barangay_id_household_no_key" ON "households"("barangay_id", "household_no");

-- Phase 3 stored household_id without a households table; clear any stray values before adding the FK.
UPDATE "residents" SET "household_id" = NULL WHERE "household_id" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "residents" ADD CONSTRAINT "residents_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "households" ADD CONSTRAINT "households_barangay_id_fkey" FOREIGN KEY ("barangay_id") REFERENCES "barangays"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "households" ADD CONSTRAINT "households_head_id_fkey" FOREIGN KEY ("head_id") REFERENCES "residents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
