-- AlterTable
ALTER TABLE "exam_schedules" ADD COLUMN     "compartmental_group_id" UUID;

-- CreateIndex
CREATE INDEX "exam_schedules_compartmental_group_id_idx" ON "exam_schedules"("compartmental_group_id");
