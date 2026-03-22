-- DropForeignKey
ALTER TABLE "exam_schedules" DROP CONSTRAINT "exam_schedules_exam_center_id_fkey";

-- AddForeignKey
ALTER TABLE "exam_schedules" ADD CONSTRAINT "exam_schedules_exam_center_id_fkey" FOREIGN KEY ("exam_center_id") REFERENCES "exam_centers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
