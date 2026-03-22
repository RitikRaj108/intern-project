-- CreateTable
CREATE TABLE "faculty_attendances" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "image_url" TEXT NOT NULL,
    "image_hash" VARCHAR(64) NOT NULL,
    "latitude" DECIMAL(10,7) NOT NULL,
    "longitude" DECIMAL(10,7) NOT NULL,
    "date" DATE NOT NULL,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "faculty_attendances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "faculty_attendances_user_id_idx" ON "faculty_attendances"("user_id");

-- CreateIndex
CREATE INDEX "faculty_attendances_date_idx" ON "faculty_attendances"("date");

-- CreateIndex
CREATE UNIQUE INDEX "faculty_attendances_user_id_date_key" ON "faculty_attendances"("user_id", "date");

-- AddForeignKey
ALTER TABLE "faculty_attendances" ADD CONSTRAINT "faculty_attendances_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
