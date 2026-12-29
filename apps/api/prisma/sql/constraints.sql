-- PostGIS spatial index for fast exact 1 KM kitchen discovery
CREATE INDEX IF NOT EXISTS idx_kitchen_location_gist
  ON "Kitchen" USING GIST (location);

-- Atomic capacity invariant: reserved quantity can never exceed total capacity or go negative
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_daily_capacity_bounds'
  ) THEN
    ALTER TABLE "DailyCapacity"
      ADD CONSTRAINT chk_daily_capacity_bounds
      CHECK ("reservedQty" >= 0 AND "reservedQty" <= "totalQty");
  END IF;
END $$;

-- Money & rating integrity invariants
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_review_rating_range'
  ) THEN
    ALTER TABLE "Review"
      ADD CONSTRAINT chk_review_rating_range
      CHECK ("rating" >= 1 AND "rating" <= 5);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_ledger_amount_positive'
  ) THEN
    ALTER TABLE "PartnerLedgerEntry"
      ADD CONSTRAINT chk_ledger_amount_positive
      CHECK ("amountPaise" > 0);
  END IF;
END $$;

-- Auto-sync PostGIS geography point whenever Kitchen lat/lng is inserted or updated
CREATE OR REPLACE FUNCTION sync_kitchen_location()
RETURNS TRIGGER AS $$
BEGIN
  NEW.location := ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326)::geography;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_kitchen_location ON "Kitchen";
CREATE TRIGGER trg_sync_kitchen_location
  BEFORE INSERT OR UPDATE OF lat, lng ON "Kitchen"
  FOR EACH ROW
  EXECUTE FUNCTION sync_kitchen_location();
