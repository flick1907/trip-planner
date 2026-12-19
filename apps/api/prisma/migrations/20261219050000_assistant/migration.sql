BEGIN;
-- CreateEnum
CREATE TYPE "assistant_role" AS ENUM ('user', 'assistant');








-- CreateTable
CREATE TABLE "assistant_messages" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "assistant_role" NOT NULL,
    "content" TEXT NOT NULL,
    "suggestions" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assistant_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "assistant_messages_trip_id_user_id_created_at_idx" ON "assistant_messages"("trip_id", "user_id", "created_at");

-- CreateIndex
CREATE INDEX "assistant_messages_user_id_role_created_at_idx" ON "assistant_messages"("user_id", "role", "created_at");

-- AddForeignKey
ALTER TABLE "assistant_messages" ADD CONSTRAINT "assistant_messages_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assistant_messages" ADD CONSTRAINT "assistant_messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "assistant_messages" ADD CONSTRAINT "assistant_messages_len_chk" CHECK (char_length("content") BETWEEN 1 AND 8000);
COMMIT;
