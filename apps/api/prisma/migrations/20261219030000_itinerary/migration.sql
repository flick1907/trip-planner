BEGIN;
-- CreateEnum
CREATE TYPE "itinerary_item_status" AS ENUM ('proposed', 'planned');






-- CreateTable
CREATE TABLE "itinerary_days" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "day_number" INTEGER NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "itinerary_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itinerary_items" (
    "id" UUID NOT NULL,
    "day_id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "destination_id" UUID,
    "place_id" UUID,
    "title" VARCHAR(120) NOT NULL,
    "start_time" VARCHAR(5),
    "end_time" VARCHAR(5),
    "duration_minutes" INTEGER,
    "position" TEXT COLLATE "C" NOT NULL,
    "estimated_cost_minor" BIGINT,
    "include_in_budget" BOOLEAN NOT NULL DEFAULT true,
    "status" "itinerary_item_status" NOT NULL DEFAULT 'planned',
    "notes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_member_id" UUID NOT NULL,
    "updated_by_member_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "itinerary_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "itinerary_days_trip_id_date_key" ON "itinerary_days"("trip_id", "date");

-- CreateIndex
CREATE INDEX "itinerary_items_day_id_position_idx" ON "itinerary_items"("day_id", "position");

-- CreateIndex
CREATE INDEX "itinerary_items_trip_id_idx" ON "itinerary_items"("trip_id");

-- AddForeignKey
ALTER TABLE "itinerary_days" ADD CONSTRAINT "itinerary_days_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_day_id_fkey" FOREIGN KEY ("day_id") REFERENCES "itinerary_days"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_created_by_member_id_fkey" FOREIGN KEY ("created_by_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_updated_by_member_id_fkey" FOREIGN KEY ("updated_by_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Raw constraints (DATABASE_SCHEMA §ItineraryDay/§ItineraryItem)
ALTER TABLE "itinerary_days" ADD CONSTRAINT "itinerary_days_day_number_chk" CHECK ("day_number" >= 1);
ALTER TABLE "itinerary_days" ADD CONSTRAINT "itinerary_days_id_trip_key" UNIQUE ("id", "trip_id");
-- An item's trip must be its day's trip (isolation by construction).
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_day_trip_fkey" FOREIGN KEY ("day_id", "trip_id") REFERENCES "itinerary_days"("id", "trip_id") ON DELETE RESTRICT;
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_time_fmt_chk" CHECK (("start_time" IS NULL OR "start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') AND ("end_time" IS NULL OR "end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'));
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_time_order_chk" CHECK ("start_time" IS NULL OR "end_time" IS NULL OR "end_time" > "start_time");
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_duration_chk" CHECK ("duration_minutes" IS NULL OR "duration_minutes" > 0);
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_cost_chk" CHECK ("estimated_cost_minor" IS NULL OR "estimated_cost_minor" >= 0);
-- Live items have unique positions within a day; soft-deleted ones keep theirs without blocking.
CREATE UNIQUE INDEX "itinerary_items_day_position_live_key" ON "itinerary_items"("day_id", "position") WHERE "deleted_at" IS NULL;
COMMIT;
