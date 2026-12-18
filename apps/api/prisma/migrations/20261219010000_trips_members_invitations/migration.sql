
-- CreateEnum
CREATE TYPE "trip_status" AS ENUM ('planning', 'confirmed', 'archived');

-- CreateEnum
CREATE TYPE "itinerary_edit_policy" AS ENUM ('members', 'admins');

-- CreateEnum
CREATE TYPE "member_role" AS ENUM ('owner', 'admin', 'member');

-- CreateEnum
CREATE TYPE "member_status" AS ENUM ('active', 'left', 'removed');

-- CreateEnum
CREATE TYPE "invite_role" AS ENUM ('admin', 'member');

-- CreateEnum
CREATE TYPE "invitation_status" AS ENUM ('pending', 'accepted', 'revoked', 'expired');

-- CreateTable
CREATE TABLE "trips" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "trip_status" NOT NULL DEFAULT 'planning',
    "itinerary_edit_policy" "itinerary_edit_policy" NOT NULL DEFAULT 'members',
    "created_by" UUID NOT NULL,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_members" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "member_role" NOT NULL,
    "status" "member_status" NOT NULL DEFAULT 'active',
    "joined_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMPTZ,

    CONSTRAINT "trip_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_invitations" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "created_by_member_id" UUID NOT NULL,
    "email" CITEXT,
    "role_on_join" "invite_role" NOT NULL DEFAULT 'member',
    "expires_at" TIMESTAMPTZ NOT NULL,
    "max_uses" INTEGER,
    "use_count" INTEGER NOT NULL DEFAULT 0,
    "status" "invitation_status" NOT NULL DEFAULT 'pending',
    "revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL,
    "trip_id" UUID,
    "actor_user_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "request_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "trips_status_idx" ON "trips"("status");

-- CreateIndex
CREATE INDEX "trip_members_user_id_status_idx" ON "trip_members"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "trip_members_trip_id_user_id_key" ON "trip_members"("trip_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "trip_invitations_token_hash_key" ON "trip_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "trip_invitations_trip_id_status_idx" ON "trip_invitations"("trip_id", "status");

-- CreateIndex
CREATE INDEX "audit_events_trip_id_created_at_idx" ON "audit_events"("trip_id", "created_at");

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_members" ADD CONSTRAINT "trip_members_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_members" ADD CONSTRAINT "trip_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_invitations" ADD CONSTRAINT "trip_invitations_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_invitations" ADD CONSTRAINT "trip_invitations_created_by_member_id_fkey" FOREIGN KEY ("created_by_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ── Constraints Prisma cannot express (DECISIONS D-004) ──

-- DATABASE_SCHEMA.md §Trip
ALTER TABLE "trips" ADD CONSTRAINT "trips_date_order" CHECK ("end_date" >= "start_date");
ALTER TABLE "trips" ADD CONSTRAINT "trips_max_length" CHECK ("end_date" - "start_date" <= 90);
ALTER TABLE "trips" ADD CONSTRAINT "trips_name_len" CHECK (char_length(btrim("name")) BETWEEN 1 AND 80);
ALTER TABLE "trips" ADD CONSTRAINT "trips_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$');

-- DATABASE_SCHEMA.md §TripMember: exactly one active owner per trip
CREATE UNIQUE INDEX "trip_members_one_active_owner" ON "trip_members"("trip_id")
  WHERE "role" = 'owner' AND "status" = 'active';
-- Target for composite FKs that pin a member to its trip
ALTER TABLE "trip_members" ADD CONSTRAINT "trip_members_id_trip_id_key" UNIQUE ("id", "trip_id");

-- DATABASE_SCHEMA.md §TripInvitation
ALTER TABLE "trip_invitations" ADD CONSTRAINT "trip_invitations_use_count_nonneg" CHECK ("use_count" >= 0);
ALTER TABLE "trip_invitations" ADD CONSTRAINT "trip_invitations_use_count_max"
  CHECK ("max_uses" IS NULL OR "use_count" <= "max_uses");
ALTER TABLE "trip_invitations" ADD CONSTRAINT "trip_invitations_creator_same_trip"
  FOREIGN KEY ("created_by_member_id", "trip_id") REFERENCES "trip_members"("id", "trip_id") ON DELETE RESTRICT;

-- SECURITY.md §Audit: append-only. Trigger instead of role grants so it holds for any DB role.
CREATE FUNCTION "audit_events_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only';
END $$;
CREATE TRIGGER "audit_events_no_update_delete" BEFORE UPDATE OR DELETE ON "audit_events"
  FOR EACH ROW EXECUTE FUNCTION "audit_events_append_only"();
