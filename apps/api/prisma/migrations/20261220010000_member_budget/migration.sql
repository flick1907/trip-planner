BEGIN;
CREATE TABLE "member_budget_estimates" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "max_total_minor" BIGINT NOT NULL,
    "note" TEXT,
    "origin_name" TEXT,
    "origin_lat" DOUBLE PRECISION,
    "origin_lng" DOUBLE PRECISION,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "member_budget_estimates_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "member_budget_estimates_amount_check" CHECK ("max_total_minor" >= 0),
    CONSTRAINT "member_budget_estimates_origin_check" CHECK (
      ("origin_name" IS NULL AND "origin_lat" IS NULL AND "origin_lng" IS NULL)
      OR ("origin_name" IS NOT NULL AND "origin_lat" BETWEEN -90 AND 90 AND "origin_lng" BETWEEN -180 AND 180)
    )
);
CREATE UNIQUE INDEX "member_budget_estimates_member_id_key" ON "member_budget_estimates"("member_id");
CREATE UNIQUE INDEX "member_budget_estimates_trip_id_member_id_key" ON "member_budget_estimates"("trip_id", "member_id");
ALTER TABLE "member_budget_estimates" ADD CONSTRAINT "member_budget_estimates_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "member_budget_estimates" ADD CONSTRAINT "member_budget_estimates_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "trip_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
COMMIT;
