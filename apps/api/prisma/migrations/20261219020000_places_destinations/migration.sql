BEGIN;
-- CreateEnum
CREATE TYPE "place_provider" AS ENUM ('maptiler', 'manual');

-- CreateEnum
CREATE TYPE "place_source" AS ENUM ('external_api', 'user_provided');

-- CreateEnum
CREATE TYPE "destination_category" AS ENUM ('accommodation', 'sightseeing', 'food', 'transport', 'activity', 'other');

-- CreateEnum
CREATE TYPE "destination_status" AS ENUM ('suggested', 'shortlisted', 'confirmed', 'rejected');


-- CreateTable
CREATE TABLE "places" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "provider" "place_provider" NOT NULL,
    "provider_place_id" TEXT,
    "source" "place_source" NOT NULL,
    "raw" JSONB,
    "fetched_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "destinations" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "place_id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "category" "destination_category" NOT NULL,
    "description" TEXT,
    "estimated_cost_minor" BIGINT,
    "currency" CHAR(3),
    "start_date" DATE,
    "end_date" DATE,
    "notes" TEXT,
    "status" "destination_status" NOT NULL DEFAULT 'suggested',
    "alternative_to_id" UUID,
    "suggested_by_member_id" UUID NOT NULL,
    "confirmed_by_member_id" UUID,
    "confirmed_at" TIMESTAMPTZ,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "destinations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "destinations_trip_id_status_idx" ON "destinations"("trip_id", "status");

-- CreateIndex
CREATE INDEX "destinations_trip_id_category_idx" ON "destinations"("trip_id", "category");

-- AddForeignKey
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_alternative_to_id_fkey" FOREIGN KEY ("alternative_to_id") REFERENCES "destinations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_suggested_by_member_id_fkey" FOREIGN KEY ("suggested_by_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_confirmed_by_member_id_fkey" FOREIGN KEY ("confirmed_by_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ── Constraints Prisma cannot express (DECISIONS D-004) ──
-- DATABASE_SCHEMA §Place
ALTER TABLE "places" ADD CONSTRAINT "places_lat_range" CHECK ("latitude" BETWEEN -90 AND 90);
ALTER TABLE "places" ADD CONSTRAINT "places_lng_range" CHECK ("longitude" BETWEEN -180 AND 180);
ALTER TABLE "places" ADD CONSTRAINT "places_provider_ref" CHECK ("provider" = 'manual' OR "provider_place_id" IS NOT NULL);
CREATE UNIQUE INDEX "places_provider_ref_key" ON "places"("provider", "provider_place_id")
  WHERE "provider_place_id" IS NOT NULL;

-- DATABASE_SCHEMA §Destination
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_cost_nonneg" CHECK ("estimated_cost_minor" IS NULL OR "estimated_cost_minor" >= 0);
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_date_order" CHECK ("end_date" IS NULL OR "start_date" IS NULL OR "end_date" >= "start_date");
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_currency_format" CHECK ("currency" IS NULL OR "currency" ~ '^[A-Z]{3}$');
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_title_len" CHECK (char_length(btrim("title")) BETWEEN 1 AND 120);
-- Trip-pinned references: suggester/confirmer are members of the same trip; alternatives stay in-trip.
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_id_trip_id_key" UNIQUE ("id", "trip_id");
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_suggester_same_trip"
  FOREIGN KEY ("suggested_by_member_id", "trip_id") REFERENCES "trip_members"("id", "trip_id") ON DELETE RESTRICT;
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_confirmer_same_trip"
  FOREIGN KEY ("confirmed_by_member_id", "trip_id") REFERENCES "trip_members"("id", "trip_id") ON DELETE RESTRICT;
ALTER TABLE "destinations" ADD CONSTRAINT "destinations_alternative_same_trip"
  FOREIGN KEY ("alternative_to_id", "trip_id") REFERENCES "destinations"("id", "trip_id") ON DELETE RESTRICT;
COMMIT;
