-- Survey anonymity: separate "has responded" marker from the answers.
CREATE TABLE "survey_respondents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "survey_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "survey_respondents_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "survey_respondents_tenant_id_survey_id_employee_id_key" ON "survey_respondents"("tenant_id", "survey_id", "employee_id");
CREATE INDEX "survey_respondents_tenant_id_idx" ON "survey_respondents"("tenant_id");

ALTER TABLE "survey_respondents" ADD CONSTRAINT "survey_respondents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "survey_respondents" ADD CONSTRAINT "survey_respondents_survey_id_fkey" FOREIGN KEY ("survey_id") REFERENCES "surveys"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "survey_respondents" ADD CONSTRAINT "survey_respondents_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security: survey_respondents
ALTER TABLE "survey_respondents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "survey_respondents" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "survey_respondents" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Backfill markers for every existing response, then unlink anonymous surveys' answers from people.
INSERT INTO "survey_respondents" ("id", "tenant_id", "survey_id", "employee_id", "created_at")
SELECT gen_random_uuid(), "tenant_id", "survey_id", "employee_id", "submitted_at"
FROM "survey_responses"
WHERE "employee_id" IS NOT NULL
ON CONFLICT DO NOTHING;

ALTER TABLE "survey_responses" ALTER COLUMN "employee_id" DROP NOT NULL;

UPDATE "survey_responses" r
SET "employee_id" = NULL, "submitted_at" = date_trunc('day', r."submitted_at")
FROM "surveys" s
WHERE s."id" = r."survey_id" AND s."is_anonymous" = true;

-- Life-event verification: only an HR-verified event opens an off-cycle enrollment window.
ALTER TABLE "life_events" ADD COLUMN "verified_at" TIMESTAMPTZ(6);
ALTER TABLE "life_events" ADD COLUMN "verified_by_user_id" UUID;
-- Events recorded before this change were already honoured; keep them valid.
UPDATE "life_events" SET "verified_at" = "created_at" WHERE "verified_at" IS NULL;
