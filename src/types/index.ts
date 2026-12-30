// Bangya TypeScript types
export type UserRole = 'customer' | 'partner' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'pending_verification';
export type KitchenStatus = 'pending' | 'verified' | 'active' | 'suspended' | 'rejected';
export type SubscriptionPlan = '15_day' | 'monthly';
export type SubscriptionStatus = 'pending_payment' | 'active' | 'expired' | 'cancelled' | 'refunded';
export type OrderStatus = 'scheduled' | 'preparing' | 'ready' | 'picked_up' | 'missed' | 'cancelled' | 'refunded';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'partially_refunded';
export type SettlementStatus = 'pending' | 'paid' | 'failed' | 'reconciled';

export interface User {
  id: string;
  email?: string | null;
  phone?: string | null;
  role: UserRole;
  status: AccountStatus;
  full_name?: string | null;
  avatar_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Kitchen {
  id: string;
  partner_id: string;
  name: string;
  slug: string;
  description?: string | null;
  address: string;
  latitude: number;
  longitude: number;
  phone?: string | null;
  email?: string | null;
  operating_hours: Record<string, unknown>;
  meal_timings: Record<string, unknown>;
  status: KitchenStatus;
  commission_rate: number;
  verified_at?: string | null;
  verified_by?: string | null;
  created_at: string;
  updated_at: string;
  distance_meters?: number;
}

export interface MenuItem {
  id: string;
  kitchen_id: string;
  name: string;
  description?: string | null;
  price_paise: number;
  category?: string | null;
  is_available: boolean;
  ingredients?: string | null;
  allergens?: string | null;
  image_url?: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface MealSlot {
  id: string;
  kitchen_id: string;
  name: string;
  start_time: string;
  end_time: string;
  days_of_week: number[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Capacity {
  id: string;
  kitchen_id: string;
  meal_slot_id: string;
  date: string;
  total_capacity: number;
  reserved_quantity: number;
}

export interface Subscription {
  id: string;
  customer_id: string;
  kitchen_id: string;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  start_date: string;
  end_date: string;
  amount_paise: number;
  payment_reference?: string | null;
  created_at: string;
  updated_at: string;
}

export interface MealOrder {
  id: string;
  subscription_id: string;
  customer_id: string;
  kitchen_id: string;
  menu_item_id?: string | null;
  meal_slot_id?: string | null;
  order_date: string;
  status: OrderStatus;
  pickup_token?: string | null;
  pickup_token_expires_at?: string | null;
  pickup_verified_at?: string | null;
  pickup_verified_by?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  subscription_id?: string | null;
  customer_id: string;
  gateway: string;
  gateway_reference: string;
  amount_paise: number;
  currency: string;
  status: PaymentStatus;
  webhook_payload: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Refund {
  id: string;
  payment_id: string;
  subscription_id?: string | null;
  amount_paise: number;
  reason?: string | null;
  status: PaymentStatus;
  gateway_reference?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PickupToken {
  id: string;
  meal_order_id: string;
  token: string;
  expires_at: string;
  used_at?: string | null;
  used_by?: string | null;
  created_at: string;
}

export interface PartnerLedger {
  id: string;
  kitchen_id: string;
  meal_order_id?: string | null;
  transaction_type: string;
  gross_paise: number;
  commission_paise: number;
  net_paise: number;
  reference?: string | null;
  created_at: string;
}

export interface Settlement {
  id: string;
  kitchen_id: string;
  period_start: string;
  period_end: string;
  gross_paise: number;
  commission_paise: number;
  net_paise: number;
  status: SettlementStatus;
  payout_reference?: string | null;
  paid_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: string;
  kitchen_id: string;
  customer_id: string;
  rating: number;
  comment?: string | null;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  customer_id: string;
  kitchen_id?: string | null;
  subject: string;
  description: string;
  status: string;
  priority: string;
  assigned_to?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_id?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  old_values: Record<string, unknown>;
  new_values: Record<string, unknown>;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at: string;
}
