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

-- ─────────────────── Phase 4: Model B & 3D constraints ───────────────────

-- Chef booking headcount must be positive
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_chef_booking_headcount') THEN
    ALTER TABLE "ChefBooking"
      ADD CONSTRAINT chk_chef_booking_headcount
      CHECK ("headcount" > 0 AND "durationHours" > 0);
  END IF;
END $$;

-- Chef booking money amounts must be non-negative
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_chef_booking_money') THEN
    ALTER TABLE "ChefBooking"
      ADD CONSTRAINT chk_chef_booking_money
      CHECK ("basePricePaise" >= 0 AND "subtotalPaise" >= 0 AND "totalPaise" >= 0 AND "commissionPaise" >= 0 AND "netPayablePaise" >= 0);
  END IF;
END $$;

-- Dish pricing rule headcount bounds
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_dish_pricing_headcount') THEN
    ALTER TABLE "DishPricingRule"
      ADD CONSTRAINT chk_dish_pricing_headcount
      CHECK ("minHeadcount" >= 1 AND "maxHeadcount" >= "minHeadcount");
  END IF;
END $$;

-- Delivery zone radius must be positive
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_delivery_zone_radius') THEN
    ALTER TABLE "DeliveryZone"
      ADD CONSTRAINT chk_delivery_zone_radius
      CHECK ("radiusMeters" > 0);
  END IF;
END $$;

-- Kitchen 3D asset file size must be non-negative
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_kitchen_3d_asset_size') THEN
    ALTER TABLE "Kitchen3DAsset"
      ADD CONSTRAINT chk_kitchen_3d_asset_size
      CHECK ("fileSizeBytes" >= 0);
  END IF;
END $$;

-- Agent event retry count must not exceed max retries
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_agent_event_retries') THEN
    ALTER TABLE "AgentEvent"
      ADD CONSTRAINT chk_agent_event_retries
      CHECK ("retryCount" >= 0 AND "retryCount" <= "maxRetries");
  END IF;
END $$;

-- Feature flag: delivery is OFF by default. DeliveryZone.isActive defaults to false in schema.
-- Enforce via a platform setting row:
INSERT INTO "PlatformSetting" ("key", "valueJson", "description")
VALUES ('delivery_enabled', 'false'::jsonb, 'OFF-by-default feature flag: when false, all delivery routes return 404/403')
ON CONFLICT ("key") DO UPDATE SET "valueJson" = EXCLUDED."valueJson", "description" = EXCLUDED."description";
