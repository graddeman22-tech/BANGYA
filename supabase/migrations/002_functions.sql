-- Bangya MVP Database Schema - PostGIS Functions
-- Add this after the initial schema

-- Function to find kitchens within radius
CREATE OR REPLACE FUNCTION kitchens_nearby(
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  radius_meters INTEGER DEFAULT 1000
)
RETURNS TABLE (
  id UUID,
  partner_id UUID,
  name TEXT,
  slug TEXT,
  description TEXT,
  address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  phone TEXT,
  email TEXT,
  operating_hours JSONB,
  meal_timings JSONB,
  status kitchen_status,
  commission_rate INTEGER,
  verified_at TIMESTAMPTZ,
  verified_by UUID,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  distance_meters DOUBLE PRECISION
) LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT
    k.id,
    k.partner_id,
    k.name,
    k.slug,
    k.description,
    k.address,
    k.latitude,
    k.longitude,
    k.phone,
    k.email,
    k.operating_hours,
    k.meal_timings,
    k.status,
    k.commission_rate,
    k.verified_at,
    k.verified_by,
    k.created_at,
    k.updated_at,
    ST_Distance(
      k.location,
      ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
    ) AS distance_meters
  FROM kitchens k
  WHERE k.status IN ('verified', 'active')
    AND ST_DWithin(
      k.location,
      ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography,
      radius_meters
    )
  ORDER BY distance_meters;
$$;

-- Function to check and reserve capacity atomically
CREATE OR REPLACE FUNCTION reserve_capacity(
  p_kitchen_id UUID,
  p_meal_slot_id UUID,
  p_date DATE,
  p_quantity INTEGER DEFAULT 1
)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE
  available INTEGER;
BEGIN
  SELECT (total_capacity - reserved_quantity) INTO available
  FROM capacity
  WHERE kitchen_id = p_kitchen_id
    AND meal_slot_id = p_meal_slot_id
    AND date = p_date
  FOR UPDATE;

  IF available IS NULL THEN
    RETURN FALSE;
  END IF;

  IF available < p_quantity THEN
    RETURN FALSE;
  END IF;

  UPDATE capacity
  SET reserved_quantity = reserved_quantity + p_quantity
  WHERE kitchen_id = p_kitchen_id
    AND meal_slot_id = p_meal_slot_id
    AND date = p_date;

  RETURN TRUE;
END;
$$;

-- Function to release capacity
CREATE OR REPLACE FUNCTION release_capacity(
  p_kitchen_id UUID,
  p_meal_slot_id UUID,
  p_date DATE,
  p_quantity INTEGER DEFAULT 1
)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  UPDATE capacity
  SET reserved_quantity = GREATEST(reserved_quantity - p_quantity, 0)
  WHERE kitchen_id = p_kitchen_id
    AND meal_slot_id = p_meal_slot_id
    AND date = p_date;
END;
$$;

-- Function to generate pickup token
CREATE OR REPLACE FUNCTION generate_pickup_token(
  p_meal_order_id UUID,
  p_expires_in_hours INTEGER DEFAULT 24
)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_token TEXT;
BEGIN
  v_token := substr(md5(random()::text || clock_timestamp()::text), 1, 8);

  INSERT INTO pickup_tokens (meal_order_id, token, expires_at)
  VALUES (p_meal_order_id, v_token, now() + (p_expires_in_hours || ' hours')::interval);

  RETURN v_token;
END;
$$;

-- Function to verify pickup token
CREATE OR REPLACE FUNCTION verify_pickup_token(
  p_token TEXT,
  p_partner_id UUID
)
RETURNS TABLE (
  success BOOLEAN,
  meal_order_id UUID,
  customer_id UUID,
  kitchen_id UUID,
  menu_item_name TEXT,
  order_date DATE
) LANGUAGE plpgsql AS $$
DECLARE
  v_meo RECORD;
BEGIN
  SELECT mo.id, mo.customer_id, mo.kitchen_id, mi.name as menu_item_name, mo.order_date
  INTO v_meo
  FROM meal_orders mo
  LEFT JOIN menu_items mi ON mi.id = mo.menu_item_id
  JOIN pickup_tokens pt ON pt.meal_order_id = mo.id
  JOIN kitchens k ON k.id = mo.kitchen_id
  WHERE pt.token = p_token
    AND k.partner_id = p_partner_id
    AND pt.used_at IS NULL
    AND pt.expires_at > now()
    AND mo.status IN ('ready', 'preparing', 'scheduled');

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, NULL, NULL, NULL, NULL, NULL;
    RETURN;
  END IF;

  UPDATE pickup_tokens
  SET used_at = now(), used_by = p_partner_id
  WHERE token = p_token;

  UPDATE meal_orders
  SET status = 'picked_up', pickup_verified_at = now(), pickup_verified_by = p_partner_id
  WHERE id = v_meo.id;

  RETURN QUERY SELECT TRUE, v_meo.id, v_meo.customer_id, v_meo.kitchen_id, v_meo.menu_item_name, v_meo.order_date;
END;
$$;

-- Function to calculate weekly settlement
CREATE OR REPLACE FUNCTION calculate_weekly_settlement(
  p_kitchen_id UUID,
  p_period_start DATE,
  p_period_end DATE
)
RETURNS TABLE (
  gross_paise BIGINT,
  commission_paise BIGINT,
  net_paise BIGINT
) LANGUAGE plpgsql AS $$
DECLARE
  v_commission_rate INTEGER;
BEGIN
  SELECT commission_rate INTO v_commission_rate FROM kitchens WHERE id = p_kitchen_id;

  RETURN QUERY
  SELECT
    COALESCE(SUM(pl.gross_paise), 0)::BIGINT,
    COALESCE(SUM(pl.commission_paise), 0)::BIGINT,
    COALESCE(SUM(pl.net_paise), 0)::BIGINT
  FROM partner_ledger pl
  WHERE pl.kitchen_id = p_kitchen_id
    AND pl.created_at >= p_period_start
    AND pl.created_at <= p_period_end + INTERVAL '1 day'
    AND pl.transaction_type IN ('sale', 'refund', 'commission', 'adjustment');
END;
$$;
