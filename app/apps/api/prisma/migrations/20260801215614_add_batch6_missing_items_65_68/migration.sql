-- AlterTable
ALTER TABLE "critical_roles" ADD COLUMN     "review_cycle_id" UUID;

-- AlterTable
ALTER TABLE "feed_posts" ADD COLUMN     "file_id" UUID;

-- CreateTable
CREATE TABLE "learning_questions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "question_text" TEXT NOT NULL,
    "options" TEXT[],
    "correct_option_index" INTEGER NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "succession_review_cycles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "period_label" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Open',
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalized_at" TIMESTAMPTZ(6),

    CONSTRAINT "succession_review_cycles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "check_in_agenda_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "check_in_id" UUID NOT NULL,
    "topic" TEXT NOT NULL,
    "added_by_employee_id" UUID NOT NULL,
    "is_discussed" BOOLEAN NOT NULL DEFAULT false,
    "discussed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "check_in_agenda_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "learning_questions_tenant_id_idx" ON "learning_questions"("tenant_id");

-- CreateIndex
CREATE INDEX "learning_questions_tenant_id_course_id_idx" ON "learning_questions"("tenant_id", "course_id");

-- CreateIndex
CREATE INDEX "succession_review_cycles_tenant_id_idx" ON "succession_review_cycles"("tenant_id");

-- CreateIndex
CREATE INDEX "check_in_agenda_items_tenant_id_idx" ON "check_in_agenda_items"("tenant_id");

-- CreateIndex
CREATE INDEX "check_in_agenda_items_tenant_id_check_in_id_idx" ON "check_in_agenda_items"("tenant_id", "check_in_id");

-- AddForeignKey
ALTER TABLE "learning_questions" ADD CONSTRAINT "learning_questions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "learning_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_questions" ADD CONSTRAINT "learning_questions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "critical_roles" ADD CONSTRAINT "critical_roles_review_cycle_id_fkey" FOREIGN KEY ("review_cycle_id") REFERENCES "succession_review_cycles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "succession_review_cycles" ADD CONSTRAINT "succession_review_cycles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_in_agenda_items" ADD CONSTRAINT "check_in_agenda_items_check_in_id_fkey" FOREIGN KEY ("check_in_id") REFERENCES "check_ins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_in_agenda_items" ADD CONSTRAINT "check_in_agenda_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_posts" ADD CONSTRAINT "feed_posts_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "stored_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RowLevelSecurity
ALTER TABLE "learning_questions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "learning_questions" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "learning_questions"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "succession_review_cycles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "succession_review_cycles" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "succession_review_cycles"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "check_in_agenda_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "check_in_agenda_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "check_in_agenda_items"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
