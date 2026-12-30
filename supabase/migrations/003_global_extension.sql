-- Bangya MVP Database Schema - Global Multi-Country Extension
-- PostgreSQL + PostGIS

-- 1. Enable extensions (if not already enabled)
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Custom types (extend existing ones)
CREATE TYPE country_status AS ENUM ('active', 'inactive', 'testing');
CREATE TYPE city_status AS ENUM ('active', 'inactive', 'pending');
CREATE TYPE service_zone_status AS ENUM ('active', 'inactive');
CREATE TYPE platform_config_key AS ENUM (
  'commission_rate', 'default_radius_meters', 'max_subscription_days',
  'min_subscription_days', 'payout_cycle_days', 'tax_gst_rate',
  'default_currency', 'pickup_rule', 'delivery_rule'
);
CREATE TYPE whatsapp_message_type AS ENUM ('template', 'interactive', 'notification');
CREATE TYPE whatsapp_status AS ENUM ('queued', 'sent', 'delivered', 'failed', 'read');
CREATE TYPE ai_insight_type AS ENUM ('forecast', 'anomaly', 'summary', 'recommendation');
CREATE TYPE ticket_priority AS ENUM ('low', 'medium', 'high', 'urgent');
CREATE TYPE ticket_status AS ENUM ('open', 'in_progress', 'resolved', 'closed');

-- 3. Countries table
CREATE TABLE countries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code CHAR(2) UNIQUE NOT NULL, -- ISO 3166-1 alpha-2
  phone_code CHAR(3),
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  gst_rate DECIMAL(5,2) DEFAULT 0.00, -- Goods and Services Tax rate
  vat_rate DECIMAL(5,2) DEFAULT 0.00, -- Value Added Tax rate
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_enabled_for_bangya BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Cities table with PostGIS location
CREATE TABLE cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_id UUID NOT NULL REFERENCES countries(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  geo_location GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  population INTEGER DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for city-by-country lookup
CREATE INDEX idx_cities_country_id ON cities(country_id);
CREATE INDEX idx_cities_slug ON cities(slug);
CREATE INDEX idx_cities_location ON cities USING GIST (geo_location);

-- 5. Service zones (geographic coverage areas)
CREATE TABLE service_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id UUID NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  geo_boundary GEOGRAPHY(Polygon, 4326), -- GeoJSON polygon or envelope
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for zone lookups
CREATE INDEX idx_service_zones_city_id ON service_zones(city_id);
CREATE INDEX idx_service_zones_boundary ON service_zones USING GIST (geo_boundary);

-- 6. Verticals / product categories (modular product system)
CREATE TABLE verticals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL, -- e.g., 'home_meal_subscriptions', 'on_demand_meals'
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  default_commission_rate INTEGER DEFAULT 10, -- platform commission % for this vertical
  default_radius_meters INTEGER DEFAULT 1000,
  default_subscription_days INTEGER[] DEFAULT '{}', -- e.g., '{15,30}'
  is_delivery_available BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index
CREATE INDEX idx_verticals_slug ON verticals(slug);

-- 7. Platform configs (global + per-country overrides)
CREATE TABLE platform_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key platform_config_key NOT NULL,
  country_id UUID REFERENCES countries(id) ON DELETE SET NULL, -- NULL = global, specific = per-country
  value TEXT NOT NULL, -- stored as string, parsed based on key type
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Unique constraint: one config key per country (global keys have country_id = NULL)
CREATE UNIQUE INDEX uq_platform_configs_country_key ON platform_configs(country_id, key)
  WHERE country_id IS NOT NULL;
CREATE INDEX idx_platform_configs_key ON platform_configs(key);
CREATE INDEX idx_platform_configs_country ON platform_configs(country_id);

-- 8. WhatsApp sessions (Sandbox + Production)
CREATE TABLE whatsapp_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform ENUM('sandbox', 'cloud_api') NOT NULL DEFAULT 'sandbox',
  wa_id TEXT, -- WhatsApp business account ID
  access_token TEXT, -- encrypted in production
  verify_token TEXT NOT NULL,
  aes_key TEXT, -- for webhook decryption
  callback_url TEXT NOT NULL,
  status ENUM('active', 'paused', 'error') NOT NULL DEFAULT 'active',
  sandbox_name TEXT, -- Meta sandbox name
  setup_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. WhatsApp message logs
CREATE TABLE whatsapp_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES whatsapp_sessions(id) ON DELETE CASCADE,
  from_number TEXT NOT NULL, -- Customer/partner phone number
  to_number TEXT NOT NULL, -- WhatsApp business number
  message_type whatsapp_message_type NOT NULL,
  content_text TEXT, -- Message content (template body or interactive payload)
  content_json JSONB, -- Full message payload
  status whatsapp_status NOT NULL DEFAULT 'queued',
  error_code TEXT,
  error_message TEXT,
  direction ENUM('incoming', 'outgoing') NOT NULL DEFAULT 'outgoing',
  related_entity_type ENUM('customer', 'partner', 'admin'), -- Who the message relates to
  related_entity_id UUID,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_whatsapp_logs_session_id ON whatsapp_logs(session_id);
CREATE INDEX idx_whatsapp_logs_entity ON whatsapp_logs(related_entity_type, related_entity_id);
CREATE INDEX idx_whatsapp_logs_status ON whatsapp_logs(status);
CREATE INDEX idx_whatsapp_logs_created_at ON whatsapp_logs(created_at);

-- 10. AI insights and anomaly alerts
CREATE TABLE ai_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type ENUM('partner', 'order', 'subscription', 'kitchen', 'admin'), -- Which entity
  entity_id UUID NOT NULL,
  insight_type ai_insight_type NOT NULL,
  title TEXT NOT NULL,
  summary TEXT,
  confidence_score DECIMAL(4,2), -- 0.00 to 1.00
  data_snapshot JSONB, -- Key data points that triggered the insight
  action_required BOOLEAN NOT NULL DEFAULT false,
  action_taken_at TIMESTAMPTZ,
  acknowledged_by UUID REFERENCES users(id), -- Admin who acknowledged
  acknowledged_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ, -- Insight expires after this date
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_ai_insights_entity ON ai_insights(entity_type, entity_id);
CREATE INDEX idx_ai_insights_type ON ai_insights(insight_type);
CREATE INDEX idx_ai_insights_created ON ai_insights(created_at);

-- 11. Statement records (for PDF generation)
CREATE TABLE statement_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type ENUM('customer', 'partner') NOT NULL,
  entity_id UUID NOT NULL,
  statement_type ENUM('order_summary', 'settlement_ledger', 'payment_receipt', 'subscription_statement') NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  total_amount INTEGER NOT NULL DEFAULT 0, -- smallest currency unit
  total_tax INTEGER NOT NULL DEFAULT 0,
  pdf_path TEXT, -- Stored path after generation
  pdf_generated_at TIMESTAMPTZ,
  pdf_status ENUM('pending', 'generating', 'generated', 'failed') NOT NULL DEFAULT 'pending',
  generated_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_statement_records_entity ON statement_records(entity_type, entity_id);
CREATE INDEX idx_statement_records_type ON statement_records(statement_type);
CREATE INDEX idx_statement_records_status ON statement_records(pdf_status);

-- 12. Updated-at triggers
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply triggers to all relevant tables
CREATE TRIGGER trigger_countries_updated_at BEFORE UPDATE ON countries FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_cities_updated_at BEFORE UPDATE ON cities FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_verticals_updated_at BEFORE UPDATE ON verticals FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_platform_configs_updated_at BEFORE UPDATE ON platform_configs FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_ai_insights_updated_at BEFORE UPDATE ON ai_insights FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_statement_records_updated_at BEFORE UPDATE ON statement_records FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 13. Row Level Security (RLS)
ALTER TABLE countries ENABLE ROW LEVEL SECURITY;
ALTER TABLE cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE verticals ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE statement_records ENABLE ROW LEVEL SECURITY;

-- 14. RLS Policies

-- Countries: public read active, admins all
CREATE POLICies countries_public_read ON countries
  FOR SELECT USING (is_active = true);
CREATE POLICY countries_admin_all ON countries
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'super_admin')
  );

-- Cities: read active cities, partners/zones can read own city
CREATE POLICY cities_public_read ON cities
  FOR SELECT USING (is_active = true);
CREATE POLICY cities_partner_manage ON cities
  FOR ALL USING (
    EXISTS (SELECT 1 FROM kitchens WHERE id = ... ) -- Would need kitchen partner check
  );

-- Service zones: read active zones
CREATE POLICY service_zones_public_read ON service_zones
  FOR SELECT USING (is_active = true);

-- Verticals: read enabled verticals
CREATE POLICY verticals_public_read ON verticals
  FOR SELECT USING (is_enabled = true AND (EXTRACT(YEAR FROM now()) = 2026));

-- Platform configs: read active configs
CREATE POLICY platform_configs_public_read ON platform_configs
  FOR SELECT USING (is_active = true);
CREATE POLICY platform_configs_admin_all ON platform_configs
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'super_admin')
  );

-- WhatsApp sessions: read active sessions
CREATE POLICY whatsapp_sessions_public_read ON whatsapp_sessions
  FOR SELECT USING (status = 'active');
CREATE POLICY whatsapp_sessions_admin_all ON whatsapp_sessions
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'super_admin')
  );

-- WhatsApp logs: read based on entity access
CREATE POLICY whatsapp_logs_entity_read ON whatsapp_logs
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role IN ('super_admin', 'country_admin'))
    OR (
      related_entity_type = 'customer' AND EXISTS (
        SELECT 1 FROM users WHERE id = auth.uid() AND role = 'customer'
      )
    )
    OR (
      related_entity_type = 'partner' AND EXISTS (
        SELECT 1 FROM users WHERE id = auth.uid() AND role = 'kitchen_partner'
      )
    )
  );
CREATE POLICY whatsapp_logs_admin_all ON whatsapp_logs
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'super_admin')
  );

-- AI insights: read active insights
CREATE POLICY ai_insights_public_read ON ai_insights
  FOR SELECT USING (expires_at > now());
CREATE POLICY ai_insights_admin_all ON ai_insights
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'super_admin')
  );

-- Statement records: read based on entity access
CREATE POLICY statement_records_customer_read ON statement_records
  FOR SELECT USING (
    entity_type = 'customer' AND EXISTS (
      SELECT 1 FROM users WHERE id = auth.uid() AND role = 'customer'
    )
    OR entity_type = 'partner' AND EXISTS (
      SELECT 1 FROM users WHERE id = auth.uid() AND role = 'kitchen_partner'
    )
  );
CREATE POLICY statement_records_admin_all ON statement_records
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'super_admin')
  );