-- Bangya MVP Database Schema
-- PostgreSQL + PostGIS
-- Money stored as integer paise

-- 1. Enable extensions
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Custom types
CREATE TYPE user_role AS ENUM ('customer', 'partner', 'admin');
CREATE TYPE account_status AS ENUM ('active', 'suspended', 'pending_verification');
CREATE TYPE kitchen_status AS ENUM ('pending', 'verified', 'active', 'suspended', 'rejected');
CREATE TYPE subscription_plan AS ENUM ('15_day', 'monthly');
CREATE TYPE subscription_status AS ENUM ('pending_payment', 'active', 'expired', 'cancelled', 'refunded');
CREATE TYPE order_status AS ENUM ('scheduled', 'preparing', 'ready', 'picked_up', 'missed', 'cancelled', 'refunded');
CREATE TYPE payment_status AS ENUM ('pending', 'paid', 'failed', 'refunded', 'partially_refunded');
CREATE TYPE settlement_status AS ENUM ('pending', 'paid', 'failed', 'reconciled');

-- 3. Tables

-- users
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT,
  phone TEXT UNIQUE,
  role user_role NOT NULL DEFAULT 'customer',
  status account_status NOT NULL DEFAULT 'pending_verification',
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- kitchens
CREATE TABLE kitchens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  phone TEXT,
  email TEXT,
  operating_hours JSONB DEFAULT '{}',
  meal_timings JSONB DEFAULT '{}',
  status kitchen_status NOT NULL DEFAULT 'pending',
  commission_rate INTEGER NOT NULL DEFAULT 10, -- platform commission in percent
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- menu_items
CREATE TABLE menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kitchen_id UUID NOT NULL REFERENCES kitchens(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  price_paise INTEGER NOT NULL DEFAULT 0,
  category TEXT,
  is_available BOOLEAN NOT NULL DEFAULT true,
  ingredients TEXT,
  allergens TEXT,
  image_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- meal_slots
CREATE TABLE meal_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kitchen_id UUID NOT NULL REFERENCES kitchens(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  days_of_week INTEGER[] DEFAULT '{0,1,2,3,4,5,6}', -- 0=Sunday
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- capacity
CREATE TABLE capacity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kitchen_id UUID NOT NULL REFERENCES kitchens(id) ON DELETE CASCADE,
  meal_slot_id UUID NOT NULL REFERENCES meal_slots(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  total_capacity INTEGER NOT NULL DEFAULT 0,
  reserved_quantity INTEGER NOT NULL DEFAULT 0,
  UNIQUE(kitchen_id, meal_slot_id, date)
);

-- subscriptions
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kitchen_id UUID NOT NULL REFERENCES kitchens(id) ON DELETE CASCADE,
  plan subscription_plan NOT NULL,
  status subscription_status NOT NULL DEFAULT 'pending_payment',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  amount_paise INTEGER NOT NULL DEFAULT 0,
  payment_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- meal_orders
CREATE TABLE meal_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kitchen_id UUID NOT NULL REFERENCES kitchens(id) ON DELETE CASCADE,
  menu_item_id UUID REFERENCES menu_items(id),
  meal_slot_id UUID REFERENCES meal_slots(id),
  order_date DATE NOT NULL,
  status order_status NOT NULL DEFAULT 'scheduled',
  pickup_token TEXT,
  pickup_token_expires_at TIMESTAMPTZ,
  pickup_verified_at TIMESTAMPTZ,
  pickup_verified_by UUID REFERENCES users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- payments
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID REFERENCES subscriptions(id) ON DELETE SET NULL,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gateway TEXT NOT NULL,
  gateway_reference TEXT UNIQUE NOT NULL,
  amount_paise INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  status payment_status NOT NULL DEFAULT 'pending',
  webhook_payload JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- refunds
CREATE TABLE refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES subscriptions(id) ON DELETE SET NULL,
  amount_paise INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  status payment_status NOT NULL DEFAULT 'pending',
  gateway_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- pickup_tokens
CREATE TABLE pickup_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meal_order_id UUID NOT NULL REFERENCES meal_orders(id) ON DELETE CASCADE,
  token TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- partner_ledger
CREATE TABLE partner_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kitchen_id UUID NOT NULL REFERENCES kitchens(id) ON DELETE CASCADE,
  meal_order_id UUID REFERENCES meal_orders(id) ON DELETE SET NULL,
  transaction_type TEXT NOT NULL, -- 'sale', 'refund', 'commission', 'adjustment', 'payout'
  gross_paise INTEGER NOT NULL DEFAULT 0,
  commission_paise INTEGER NOT NULL DEFAULT 0,
  net_paise INTEGER NOT NULL DEFAULT 0,
  reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- settlements
CREATE TABLE settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kitchen_id UUID NOT NULL REFERENCES kitchens(id) ON DELETE CASCADE,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  gross_paise INTEGER NOT NULL DEFAULT 0,
  commission_paise INTEGER NOT NULL DEFAULT 0,
  net_paise INTEGER NOT NULL DEFAULT 0,
  status settlement_status NOT NULL DEFAULT 'pending',
  payout_reference TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- reviews
CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kitchen_id UUID NOT NULL REFERENCES kitchens(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(kitchen_id, customer_id)
);

-- support_tickets
CREATE TABLE support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kitchen_id UUID REFERENCES kitchens(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  priority TEXT NOT NULL DEFAULT 'medium',
  assigned_to UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- audit_logs
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  old_values JSONB DEFAULT '{}',
  new_values JSONB DEFAULT '{}',
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Indexes
CREATE INDEX idx_kitchens_location ON kitchens USING GIST (location);
CREATE INDEX idx_kitchens_partner_id ON kitchens(partner_id);
CREATE INDEX idx_kitchens_status ON kitchens(status);
CREATE INDEX idx_menu_items_kitchen_id ON menu_items(kitchen_id);
CREATE INDEX idx_meal_slots_kitchen_id ON meal_slots(kitchen_id);
CREATE INDEX idx_capacity_kitchen_date ON capacity(kitchen_id, date);
CREATE INDEX idx_subscriptions_customer_id ON subscriptions(customer_id);
CREATE INDEX idx_subscriptions_kitchen_id ON subscriptions(kitchen_id);
CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE INDEX idx_meal_orders_subscription_id ON meal_orders(subscription_id);
CREATE INDEX idx_meal_orders_kitchen_id ON meal_orders(kitchen_id);
CREATE INDEX idx_meal_orders_date ON meal_orders(order_date);
CREATE INDEX idx_meal_orders_status ON meal_orders(status);
CREATE INDEX idx_payments_gateway_reference ON payments(gateway_reference);
CREATE INDEX idx_payments_status ON payments(status);
CREATE INDEX idx_refunds_payment_id ON refunds(payment_id);
CREATE INDEX idx_pickup_tokens_token ON pickup_tokens(token);
CREATE INDEX idx_partner_ledger_kitchen_id ON partner_ledger(kitchen_id);
CREATE INDEX idx_settlements_kitchen_id ON settlements(kitchen_id);
CREATE INDEX idx_reviews_kitchen_id ON reviews(kitchen_id);
CREATE INDEX idx_support_tickets_customer_id ON support_tickets(customer_id);
CREATE INDEX idx_audit_logs_actor_id ON audit_logs(actor_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);

-- 5. Updated-at triggers
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER trigger_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_kitchens_updated_at BEFORE UPDATE ON kitchens FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_menu_items_updated_at BEFORE UPDATE ON menu_items FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_meal_slots_updated_at BEFORE UPDATE ON meal_slots FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_capacity_updated_at BEFORE UPDATE ON capacity FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_subscriptions_updated_at BEFORE UPDATE ON subscriptions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_meal_orders_updated_at BEFORE UPDATE ON meal_orders FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_payments_updated_at BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_refunds_updated_at BEFORE UPDATE ON refunds FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_partner_ledger_updated_at BEFORE UPDATE ON partner_ledger FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_settlements_updated_at BEFORE UPDATE ON settlements FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_support_tickets_updated_at BEFORE UPDATE ON support_tickets FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 6. Row Level Security (RLS)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE kitchens ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE capacity ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE pickup_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- 7. RLS Policies

-- users: read own profile, admins read all
CREATE POLICY users_own_profile ON users
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY users_admin_all ON users
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );
CREATE POLICY users_update_own ON users
  FOR UPDATE USING (auth.uid() = id);

-- kitchens: public read verified/active, partner manages own, admin all
CREATE POLICY kitchens_public_read ON kitchens
  FOR SELECT USING (status IN ('verified', 'active'));
CREATE POLICY kitchens_partner_manage ON kitchens
  FOR ALL USING (auth.uid() = partner_id);
CREATE POLICY kitchens_admin_all ON kitchens
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

-- menu_items: public read, partner manages own kitchen, admin all
CREATE POLICY menu_items_public_read ON menu_items
  FOR SELECT USING (true);
CREATE POLICY menu_items_partner_manage ON menu_items
  FOR ALL USING (
    EXISTS (SELECT 1 FROM kitchens WHERE id = menu_items.kitchen_id AND partner_id = auth.uid())
  );
CREATE POLICY menu_items_admin_all ON menu_items
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

-- meal_slots: public read, partner manages own kitchen, admin all
CREATE POLICY meal_slots_public_read ON meal_slots
  FOR SELECT USING (true);
CREATE POLICY meal_slots_partner_manage ON meal_slots
  FOR ALL USING (
    EXISTS (SELECT 1 FROM kitchens WHERE id = meal_slots.kitchen_id AND partner_id = auth.uid())
  );
CREATE POLICY meal_slots_admin_all ON meal_slots
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

-- capacity: public read, partner manages own kitchen, admin all
CREATE POLICY capacity_public_read ON capacity
  FOR SELECT USING (true);
CREATE POLICY capacity_partner_manage ON capacity
  FOR ALL USING (
    EXISTS (SELECT 1 FROM kitchens WHERE id = capacity.kitchen_id AND partner_id = auth.uid())
  );
CREATE POLICY capacity_admin_all ON capacity
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

-- subscriptions: customer reads own, partner reads own kitchen, admin all
CREATE POLICY subscriptions_customer_own ON subscriptions
  FOR SELECT USING (auth.uid() = customer_id);
CREATE POLICY subscriptions_partner_own ON subscriptions
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM kitchens WHERE id = subscriptions.kitchen_id AND partner_id = auth.uid())
  );
CREATE POLICY subscriptions_admin_all ON subscriptions
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );
CREATE POLICY subscriptions_customer_create ON subscriptions
  FOR INSERT WITH CHECK (auth.uid() = customer_id);

-- meal_orders: customer reads own, partner reads own kitchen, admin all
CREATE POLICY meal_orders_customer_own ON meal_orders
  FOR SELECT USING (auth.uid() = customer_id);
CREATE POLICY meal_orders_partner_own ON meal_orders
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM kitchens WHERE id = meal_orders.kitchen_id AND partner_id = auth.uid())
  );
CREATE POLICY meal_orders_admin_all ON meal_orders
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );
CREATE POLICY meal_orders_customer_create ON meal_orders
  FOR INSERT WITH CHECK (auth.uid() = customer_id);
CREATE POLICY meal_orders_partner_update ON meal_orders
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM kitchens WHERE id = meal_orders.kitchen_id AND partner_id = auth.uid())
  );

-- payments: customer reads own, admin all
CREATE POLICY payments_customer_own ON payments
  FOR SELECT USING (auth.uid() = customer_id);
CREATE POLICY payments_admin_all ON payments
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );
CREATE POLICY payments_customer_create ON payments
  FOR INSERT WITH CHECK (auth.uid() = customer_id);

-- refunds: customer reads own, admin all
CREATE POLICY refunds_customer_own ON refunds
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM payments WHERE id = refunds.payment_id AND customer_id = auth.uid())
  );
CREATE POLICY refunds_admin_all ON refunds
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

-- pickup_tokens: customer reads own, partner verifies own kitchen, admin all
CREATE POLICY pickup_tokens_customer_own ON pickup_tokens
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM meal_orders WHERE id = pickup_tokens.meal_order_id AND customer_id = auth.uid())
  );
CREATE POLICY pickup_tokens_partner_verify ON pickup_tokens
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM meal_orders mo
      JOIN kitchens k ON k.id = mo.kitchen_id
      WHERE mo.id = pickup_tokens.meal_order_id AND k.partner_id = auth.uid()
    )
  );
CREATE POLICY pickup_tokens_admin_all ON pickup_tokens
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );
CREATE POLICY pickup_tokens_customer_create ON pickup_tokens
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM meal_orders WHERE id = pickup_tokens.meal_order_id AND customer_id = auth.uid())
  );

-- partner_ledger: partner reads own kitchen, admin all
CREATE POLICY partner_ledger_partner_own ON partner_ledger
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM kitchens WHERE id = partner_ledger.kitchen_id AND partner_id = auth.uid())
  );
CREATE POLICY partner_ledger_admin_all ON partner_ledger
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

-- settlements: partner reads own kitchen, admin all
CREATE POLICY settlements_partner_own ON settlements
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM kitchens WHERE id = settlements.kitchen_id AND partner_id = auth.uid())
  );
CREATE POLICY settlements_admin_all ON settlements
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

-- reviews: public read, customer creates own, admin all
CREATE POLICY reviews_public_read ON reviews
  FOR SELECT USING (true);
CREATE POLICY reviews_customer_own ON reviews
  FOR ALL USING (auth.uid() = customer_id);
CREATE POLICY reviews_admin_all ON reviews
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

-- support_tickets: customer reads own, admin all
CREATE POLICY support_tickets_customer_own ON support_tickets
  FOR ALL USING (auth.uid() = customer_id);
CREATE POLICY support_tickets_admin_all ON support_tickets
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );
CREATE POLICY support_tickets_customer_create ON support_tickets
  FOR INSERT WITH CHECK (auth.uid() = customer_id);

-- audit_logs: admin all, others none
CREATE POLICY audit_logs_admin_all ON audit_logs
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );