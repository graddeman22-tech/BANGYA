export const BANGYA_CONSTANTS = {
  BRAND_NAME: 'BANGYA',
  TAGLINE: 'Ghar Jaisa Khana, Har Roz',
  MAX_DISCOVERY_RADIUS_METERS: 1000,
  CURRENCY: 'INR',
  DEFAULT_COMMISSION_BPS: 1200, // 12.00%
  MONTHLY_PLAN_DAYS: 30,
  FIFTEEN_DAY_PLAN_DAYS: 15,
  MAX_PAUSE_DAYS_PER_MONTH: 5,
  PAUSE_CUTOFF_HOUR_IST: 18, // 6 PM previous day
  WEEKLY_PAYOUT_DAY: 'MONDAY',
  // Default pilot locality coordinates (Koramangala 4th Block, Bengaluru)
  PILOT_LOCALITY: {
    name: 'Koramangala 4th Block, Bengaluru',
    lat: 12.9352,
    lng: 77.6245,
  },
} as const;

export const ROLES = ['CUSTOMER', 'PARTNER', 'ADMIN'] as const;
export type UserRole = (typeof ROLES)[number];

export const ACCOUNT_STATUSES = ['ACTIVE', 'SUSPENDED', 'PENDING_VERIFICATION'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const KITCHEN_STATUSES = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SUSPENDED'] as const;
export type KitchenStatus = (typeof KITCHEN_STATUSES)[number];

export const DIET_TYPES = ['VEG', 'NON_VEG', 'EGG', 'JAIN'] as const;
export type DietType = (typeof DIET_TYPES)[number];

export const SLOT_TYPES = ['BREAKFAST', 'LUNCH', 'DINNER', 'SUNDAY_SPECIAL'] as const;
export type SlotType = (typeof SLOT_TYPES)[number];

export const PLAN_TYPES = ['FIFTEEN_DAY', 'MONTHLY'] as const;
export type PlanType = (typeof PLAN_TYPES)[number];

export const SUBSCRIPTION_STATUSES = [
  'PENDING_PAYMENT',
  'ACTIVE',
  'PAUSED',
  'COMPLETED',
  'CANCELLED',
  'PAYMENT_FAILED',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const PREP_STATUSES = ['SCHEDULED', 'PREPARING', 'READY_FOR_PICKUP', 'CANCELLED', 'PAUSED'] as const;
export type PrepStatus = (typeof PREP_STATUSES)[number];

export const PICKUP_STATUSES = ['PENDING', 'PICKED_UP', 'MISSED_PICKUP', 'CANCELLED'] as const;
export type PickupStatus = (typeof PICKUP_STATUSES)[number];

export const ORDER_TYPES = ['SUBSCRIPTION', 'SUNDAY_SPECIAL'] as const;
export type OrderType = (typeof ORDER_TYPES)[number];

export const DOCUMENT_TYPES = ['ID_PROOF', 'ADDRESS_PROOF', 'FSSAI_LICENSE', 'BANK_PROOF', 'KITCHEN_PHOTO'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const LEDGER_ENTRY_TYPES = [
  'SALE_CREDIT',
  'COMMISSION_DEBIT',
  'REFUND_DEBIT',
  'CHARGEBACK_DEBIT',
  'ADJUSTMENT_CREDIT',
  'ADJUSTMENT_DEBIT',
  'PAYOUT_DEBIT',
] as const;
export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

export const SETTLEMENT_STATUSES = ['DRAFT', 'REVIEWED', 'PROCESSING', 'PAID', 'ON_HOLD'] as const;
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number];
