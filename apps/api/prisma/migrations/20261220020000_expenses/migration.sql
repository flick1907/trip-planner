BEGIN;

CREATE TYPE "split_mode" AS ENUM ('equal', 'exact', 'percent', 'shares');

CREATE TYPE "expense_status" AS ENUM ('active', 'voided');

CREATE TYPE "settlement_status" AS ENUM ('pending', 'confirmed', 'rejected', 'cancelled');

CREATE TYPE "expense_category" AS ENUM ('accommodation', 'transport', 'activities', 'food', 'other');

CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "paid_by_member_id" UUID NOT NULL,
    "split_mode" "split_mode" NOT NULL,
    "expense_date" DATE NOT NULL,
    "category" "expense_category",
    "notes" TEXT,
    "status" "expense_status" NOT NULL DEFAULT 'active',
    "voided_at" TIMESTAMPTZ,
    "voided_by" UUID,
    "created_by_member_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "expense_shares" (
    "id" UUID NOT NULL,
    "expense_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "share_minor" BIGINT NOT NULL,
    "weight" INTEGER,

    CONSTRAINT "expense_shares_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "settlements" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "from_member_id" UUID NOT NULL,
    "to_member_id" UUID NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "settlement_status" NOT NULL DEFAULT 'pending',
    "created_by_member_id" UUID NOT NULL,
    "confirmed_at" TIMESTAMPTZ,
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "expenses_trip_id_expense_date_idx" ON "expenses"("trip_id", "expense_date");

CREATE UNIQUE INDEX "expense_shares_expense_id_member_id_key" ON "expense_shares"("expense_id", "member_id");

CREATE INDEX "settlements_trip_id_status_idx" ON "settlements"("trip_id", "status");

ALTER TABLE "expenses" ADD CONSTRAINT "expenses_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "expenses" ADD CONSTRAINT "expenses_paid_by_member_id_fkey" FOREIGN KEY ("paid_by_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "expenses" ADD CONSTRAINT "expenses_created_by_member_id_fkey" FOREIGN KEY ("created_by_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "expense_shares" ADD CONSTRAINT "expense_shares_expense_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expense_shares" ADD CONSTRAINT "expense_shares_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "settlements" ADD CONSTRAINT "settlements_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "settlements" ADD CONSTRAINT "settlements_from_member_id_fkey" FOREIGN KEY ("from_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "settlements" ADD CONSTRAINT "settlements_to_member_id_fkey" FOREIGN KEY ("to_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "settlements" ADD CONSTRAINT "settlements_created_by_member_id_fkey" FOREIGN KEY ("created_by_member_id") REFERENCES "trip_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- DATABASE_SCHEMA §Expense/Settlement CHECKs
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_amount_check" CHECK ("amount_minor" > 0);
ALTER TABLE "expense_shares" ADD CONSTRAINT "expense_shares_share_check" CHECK ("share_minor" >= 0);
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_amount_check" CHECK ("amount_minor" > 0);
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_from_to_check" CHECK ("from_member_id" <> "to_member_id");

-- Invariant: SUM(share_minor) = amount_minor, checked at commit (deferred) so expense + shares insert together.
CREATE FUNCTION expense_shares_sum_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE eid uuid := COALESCE(NEW.expense_id, OLD.expense_id);
BEGIN
  IF (SELECT e.amount_minor FROM expenses e WHERE e.id = eid) IS DISTINCT FROM
     (SELECT COALESCE(SUM(s.share_minor), 0) FROM expense_shares s WHERE s.expense_id = eid)
     AND EXISTS (SELECT 1 FROM expenses e WHERE e.id = eid) THEN
    RAISE EXCEPTION 'expense % shares do not sum to its amount', eid USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER expense_shares_sum AFTER INSERT OR UPDATE OR DELETE ON expense_shares
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION expense_shares_sum_check();

COMMIT;
