BEGIN;
-- CreateEnum
CREATE TYPE "poll_type" AS ENUM ('destination', 'accommodation', 'activity', 'restaurant', 'other');

-- CreateEnum
CREATE TYPE "results_visibility" AS ENUM ('live', 'after_close');

-- CreateEnum
CREATE TYPE "poll_status" AS ENUM ('open', 'closed', 'cancelled');








-- CreateTable
CREATE TABLE "polls" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "type" "poll_type" NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "deadline" TIMESTAMPTZ,
    "results_visibility" "results_visibility" NOT NULL,
    "anonymous" BOOLEAN NOT NULL DEFAULT false,
    "status" "poll_status" NOT NULL DEFAULT 'open',
    "closed_at" TIMESTAMPTZ,
    "created_by_member_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "polls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "poll_options" (
    "id" UUID NOT NULL,
    "poll_id" UUID NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "destination_id" UUID,
    "position" INTEGER NOT NULL,

    CONSTRAINT "poll_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "votes" (
    "id" UUID NOT NULL,
    "poll_id" UUID NOT NULL,
    "option_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "cast_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changed_at" TIMESTAMPTZ,

    CONSTRAINT "votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decisions" (
    "id" UUID NOT NULL,
    "poll_id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "chosen_option_id" UUID NOT NULL,
    "decided_by_member_id" UUID NOT NULL,
    "decided_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rationale" TEXT,

    CONSTRAINT "decisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "polls_trip_id_status_idx" ON "polls"("trip_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "poll_options_poll_id_position_key" ON "poll_options"("poll_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "poll_options_id_poll_id_key" ON "poll_options"("id", "poll_id");

-- CreateIndex
CREATE UNIQUE INDEX "votes_poll_id_user_id_key" ON "votes"("poll_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "decisions_poll_id_key" ON "decisions"("poll_id");

-- AddForeignKey
ALTER TABLE "polls" ADD CONSTRAINT "polls_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "polls" ADD CONSTRAINT "polls_created_by_member_id_fkey" FOREIGN KEY ("created_by_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_options" ADD CONSTRAINT "poll_options_poll_id_fkey" FOREIGN KEY ("poll_id") REFERENCES "polls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_options" ADD CONSTRAINT "poll_options_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votes" ADD CONSTRAINT "votes_poll_id_fkey" FOREIGN KEY ("poll_id") REFERENCES "polls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votes" ADD CONSTRAINT "votes_option_id_poll_id_fkey" FOREIGN KEY ("option_id", "poll_id") REFERENCES "poll_options"("id", "poll_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votes" ADD CONSTRAINT "votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_poll_id_fkey" FOREIGN KEY ("poll_id") REFERENCES "polls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_chosen_option_id_poll_id_fkey" FOREIGN KEY ("chosen_option_id", "poll_id") REFERENCES "poll_options"("id", "poll_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_decided_by_member_id_fkey" FOREIGN KEY ("decided_by_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Raw constraints (DATABASE_SCHEMA §Poll/§PollOption/§Vote/§Decision)
ALTER TABLE "poll_options" ADD CONSTRAINT "poll_options_position_chk" CHECK ("position" >= 0 AND "position" < 20);
ALTER TABLE "polls" ADD CONSTRAINT "polls_closed_at_chk" CHECK ("status" = 'cancelled' OR (("status" = 'open') = ("closed_at" IS NULL)));
COMMIT;
