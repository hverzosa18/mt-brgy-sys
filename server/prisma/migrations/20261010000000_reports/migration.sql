-- AlterEnum (new audit modules for certificates and CSV exports)
ALTER TYPE "AuditModule" ADD VALUE 'certificate';
ALTER TYPE "AuditModule" ADD VALUE 'report';

-- AlterTable (certificate signatories)
ALTER TABLE "barangays" ADD COLUMN "punong_barangay" TEXT,
ADD COLUMN "secretary" TEXT;

-- CreateTable
CREATE TABLE "certificate_issuances" (
    "id" UUID NOT NULL,
    "barangay_id" UUID NOT NULL,
    "resident_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "control_no" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "or_number" TEXT,
    "amount" DECIMAL(10,2),
    "valid_until" DATE,
    "signatory" TEXT,
    "issued_by_id" UUID,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "certificate_issuances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "certificate_issuances_barangay_id_issued_at_idx" ON "certificate_issuances"("barangay_id", "issued_at" DESC);

-- CreateIndex
CREATE INDEX "certificate_issuances_resident_id_idx" ON "certificate_issuances"("resident_id");

-- CreateIndex
CREATE UNIQUE INDEX "certificate_issuances_barangay_id_control_no_key" ON "certificate_issuances"("barangay_id", "control_no");

-- AddForeignKey
ALTER TABLE "certificate_issuances" ADD CONSTRAINT "certificate_issuances_barangay_id_fkey" FOREIGN KEY ("barangay_id") REFERENCES "barangays"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificate_issuances" ADD CONSTRAINT "certificate_issuances_resident_id_fkey" FOREIGN KEY ("resident_id") REFERENCES "residents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificate_issuances" ADD CONSTRAINT "certificate_issuances_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
