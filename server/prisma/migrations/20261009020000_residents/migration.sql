-- Trigram matching for fast partial-name search (spec §5.8). Hand-written: Prisma
-- doesn't manage extensions without the postgresqlExtensions preview feature.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "ResidentStatus" AS ENUM ('active', 'deceased', 'transferred');

-- CreateEnum
CREATE TYPE "Sector" AS ENUM ('senior', 'pwd', 'solo_parent', 'four_ps', 'ip');

-- CreateTable
CREATE TABLE "residents" (
    "id" UUID NOT NULL,
    "barangay_id" UUID NOT NULL,
    "household_id" UUID,
    "first_name" TEXT NOT NULL,
    "middle_name" TEXT,
    "last_name" TEXT NOT NULL,
    "suffix" TEXT,
    "sex" TEXT NOT NULL,
    "birth_date" DATE NOT NULL,
    "birth_place" TEXT,
    "civil_status" TEXT,
    "contact" TEXT,
    "email" TEXT,
    "occupation" TEXT,
    "education" TEXT,
    "relationship_to_head" TEXT,
    "address" TEXT,
    "photo_url" TEXT,
    "valid_id_url" TEXT,
    "status" "ResidentStatus" NOT NULL DEFAULT 'active',
    "profile" JSONB,
    "sectors" "Sector"[] DEFAULT ARRAY[]::"Sector"[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "residents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "residents_barangay_id_last_name_idx" ON "residents"("barangay_id", "last_name");

-- CreateIndex
CREATE INDEX "residents_barangay_id_birth_date_idx" ON "residents"("barangay_id", "birth_date");

-- CreateIndex
CREATE INDEX "residents_household_id_idx" ON "residents"("household_id");

-- CreateIndex
CREATE INDEX "residents_sectors_idx" ON "residents" USING GIN ("sectors");

-- CreateIndex
CREATE INDEX "residents_first_name_trgm_idx" ON "residents" USING GIN ("first_name" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "residents_last_name_trgm_idx" ON "residents" USING GIN ("last_name" gin_trgm_ops);

-- AddForeignKey
ALTER TABLE "residents" ADD CONSTRAINT "residents_barangay_id_fkey" FOREIGN KEY ("barangay_id") REFERENCES "barangays"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
