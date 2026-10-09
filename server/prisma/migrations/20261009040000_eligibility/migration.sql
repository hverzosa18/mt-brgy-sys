-- CreateEnum
CREATE TYPE "EligibilityState" AS ENUM ('active', 'expired', 'revoked');

-- residents.sectors: enum array → text array, so new sectors can be configured without a migration
-- (spec §12.6). The GIN index is rebuilt automatically by ALTER COLUMN TYPE.
ALTER TABLE "residents" ALTER COLUMN "sectors" DROP DEFAULT;
ALTER TABLE "residents" ALTER COLUMN "sectors" TYPE TEXT[] USING "sectors"::TEXT[];
ALTER TABLE "residents" ALTER COLUMN "sectors" SET DEFAULT ARRAY[]::TEXT[];
DROP TYPE "Sector";

-- CreateTable
CREATE TABLE "eligibility_types" (
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "auto_rule" JSONB,
    "detail_fields" JSONB,
    "validity_years" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "eligibility_types_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "eligibilities" (
    "id" UUID NOT NULL,
    "barangay_id" UUID NOT NULL,
    "resident_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "id_number" TEXT,
    "issued_date" DATE,
    "expiry_date" DATE,
    "details" JSONB,
    "documents" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "EligibilityState" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "eligibilities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "eligibilities_barangay_id_type_status_idx" ON "eligibilities"("barangay_id", "type", "status");

-- CreateIndex
CREATE INDEX "eligibilities_expiry_date_idx" ON "eligibilities"("expiry_date");

-- CreateIndex
CREATE UNIQUE INDEX "eligibilities_resident_id_type_key" ON "eligibilities"("resident_id", "type");

-- AddForeignKey
ALTER TABLE "eligibilities" ADD CONSTRAINT "eligibilities_barangay_id_fkey" FOREIGN KEY ("barangay_id") REFERENCES "barangays"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eligibilities" ADD CONSTRAINT "eligibilities_resident_id_fkey" FOREIGN KEY ("resident_id") REFERENCES "residents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eligibilities" ADD CONSTRAINT "eligibilities_type_fkey" FOREIGN KEY ("type") REFERENCES "eligibility_types"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────────────
-- Seed the standard sectors (hand-written). Labels, rules and fields can be
-- edited later by a super admin; this only runs once.
-- ─────────────────────────────────────────────────────────────────────────
INSERT INTO "eligibility_types" ("code", "label", "description", "auto_rule", "detail_fields", "validity_years", "sort_order", "updated_at") VALUES
('senior', 'Senior Citizen', 'Residents aged 60 and above (RA 9994). Tagged automatically from the birth date.',
  '{"field": "age", "operator": ">=", "value": 60}',
  '[{"key": "pensionType", "label": "Pension", "type": "select", "options": [{"value": "none", "label": "No pension"}, {"value": "social_pension", "label": "DSWD social pension"}, {"value": "sss", "label": "SSS"}, {"value": "gsis", "label": "GSIS"}, {"value": "private", "label": "Private / other"}]},
    {"key": "pensionAmount", "label": "Monthly pension (₱)", "type": "number"}]',
  NULL, 1, CURRENT_TIMESTAMP),
('pwd', 'Person with Disability', 'PWD ID holders (RA 7277 / RA 10754).',
  NULL,
  '[{"key": "disabilityType", "label": "Type of disability", "type": "select", "options": [{"value": "deaf_hard_of_hearing", "label": "Deaf / hard of hearing"}, {"value": "intellectual", "label": "Intellectual"}, {"value": "learning", "label": "Learning"}, {"value": "mental", "label": "Mental"}, {"value": "physical", "label": "Physical (orthopedic)"}, {"value": "psychosocial", "label": "Psychosocial"}, {"value": "speech_language", "label": "Speech and language"}, {"value": "visual", "label": "Visual"}, {"value": "cancer", "label": "Cancer (RA 11215)"}, {"value": "rare_disease", "label": "Rare disease (RA 10747)"}]},
    {"key": "cause", "label": "Cause", "type": "select", "options": [{"value": "congenital", "label": "Congenital / inborn"}, {"value": "acquired", "label": "Acquired"}]}]',
  5, 2, CURRENT_TIMESTAMP),
('solo_parent', 'Solo Parent', 'Solo Parent ID holders (RA 11861).',
  NULL,
  '[{"key": "category", "label": "Category", "type": "select", "options": [{"value": "birth_due_to_rape", "label": "Gave birth as a result of rape"}, {"value": "widowed", "label": "Widow / widower"}, {"value": "spouse_detained", "label": "Spouse detained / serving sentence"}, {"value": "spouse_incapacitated", "label": "Spouse physically or mentally incapacitated"}, {"value": "separated", "label": "Legally or de facto separated"}, {"value": "annulled", "label": "Marriage annulled / nullified"}, {"value": "abandoned", "label": "Abandoned by spouse"}, {"value": "unmarried", "label": "Unmarried parent"}, {"value": "ofw_family", "label": "Spouse / family member of an OFW"}, {"value": "other", "label": "Other qualifying category"}]},
    {"key": "dependents", "label": "Number of dependents", "type": "number"}]',
  1, 3, CURRENT_TIMESTAMP),
('four_ps', '4Ps Beneficiary', 'Pantawid Pamilyang Pilipino Program household members.',
  NULL, '[]', NULL, 4, CURRENT_TIMESTAMP),
('ip', 'Indigenous People', 'Members of indigenous cultural communities (RA 8371).',
  NULL, '[{"key": "group", "label": "Ethnic group / tribe", "type": "text"}]', NULL, 5, CURRENT_TIMESTAMP);

-- Carry over Phase 3 sector tags as eligibility records (no ID numbers yet).
INSERT INTO "eligibilities" ("id", "barangay_id", "resident_id", "type", "details", "status", "updated_at")
SELECT gen_random_uuid(), r."barangay_id", r."id", s.sector,
       CASE WHEN s.sector = 'senior' THEN '{"autoTagged": true}'::jsonb ELSE '{}'::jsonb END,
       'active', CURRENT_TIMESTAMP
  FROM "residents" r, unnest(r."sectors") AS s(sector)
 WHERE s.sector IN (SELECT "code" FROM "eligibility_types")
ON CONFLICT ("resident_id", "type") DO NOTHING;
