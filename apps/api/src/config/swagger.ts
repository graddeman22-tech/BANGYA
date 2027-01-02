export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'BANGYA API',
    version: '0.1.0',
    description:
      'Ghar Jaisa Khana, Har Roz — Self-pickup home-style meal subscription marketplace API. Enforces strict 1 KM PostGIS discovery radius, integer paise accounting, atomic capacity reservation, and RBAC.',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  paths: {
    '/health': {
      get: { summary: 'API & Database health check', responses: { '200': { description: 'OK' } } },
    },
    '/auth/register': {
      post: { summary: 'Register Customer or Partner account', responses: { '201': { description: 'Created' } } },
    },
    '/auth/login': {
      post: { summary: 'Login with email or phone + password', responses: { '200': { description: 'OK' } } },
    },
    '/auth/refresh': {
      post: { summary: 'Rotate refresh cookie and issue new access token', responses: { '200': { description: 'OK' } } },
    },
    '/auth/logout': {
      post: { summary: 'Revoke refresh token and clear cookie', responses: { '200': { description: 'OK' } } },
    },
    '/auth/otp/request': {
      post: { summary: 'Request 6-digit phone OTP via configured provider', responses: { '200': { description: 'OK' } } },
    },
    '/auth/otp/verify': {
      post: { summary: 'Verify phone OTP', responses: { '200': { description: 'OK' } } },
    },
    '/auth/me': {
      get: {
        summary: 'Get authenticated user profile',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'OK' }, '401': { description: 'Unauthorized' } },
      },
    },
    '/kitchens/platform-summary': {
      get: { summary: 'Live platform counts and pilot locality config', responses: { '200': { description: 'OK' } } },
    },
    '/kitchens/discover': {
      get: {
        summary: 'PostGIS 1 KM radius discovery for approved kitchens',
        parameters: [
          { name: 'lat', in: 'query', required: true, schema: { type: 'number' } },
          { name: 'lng', in: 'query', required: true, schema: { type: 'number' } },
          { name: 'dietType', in: 'query', schema: { type: 'string', enum: ['VEG', 'NON_VEG', 'EGG', 'JAIN'] } },
          { name: 'slotType', in: 'query', schema: { type: 'string', enum: ['BREAKFAST', 'LUNCH', 'DINNER', 'SUNDAY_SPECIAL'] } },
          { name: 'sundaySpecialOnly', in: 'query', schema: { type: 'boolean' } },
        ],
        responses: { '200': { description: 'List of kitchens strictly within 1000 meters' } },
      },
    },
    '/kitchens/{slugOrId}': {
      get: { summary: 'Public kitchen profile, meal slots, menus, and reviews', responses: { '200': { description: 'OK' } } },
    },
    '/public/config': {
      get: { summary: 'Centralized public business, founder, contact, and WhatsApp metadata', responses: { '200': { description: 'OK' } } },
    },
    '/public/contact': {
      post: { summary: 'Submit Contact Us inquiry stored in PostgreSQL', responses: { '201': { description: 'Created' } } },
    },
    '/whatsapp/public-status': {
      get: { summary: 'Public status for the floating WhatsApp widget', responses: { '200': { description: 'OK' } } },
    },
    '/whatsapp/webhook': {
      get: { summary: 'Meta WhatsApp Cloud API webhook verification handshake', responses: { '200': { description: 'Verified' }, '403': { description: 'Forbidden' } } },
      post: { summary: 'Meta WhatsApp Cloud API inbound webhook (HMAC-SHA256 verified)', responses: { '200': { description: 'EVENT_RECEIVED' }, '401': { description: 'Invalid signature' } } },
    },
    '/whatsapp/link-account': {
      post: { summary: 'Link authenticated user phone to WhatsApp conversation', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/admin/whatsapp/overview': {
      get: { summary: 'Admin WhatsApp automation status and KPI metrics', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' }, '403': { description: 'Forbidden' } } },
    },
    '/admin/whatsapp/config': {
      get: { summary: 'Get WhatsApp bot & AI configuration', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
      patch: { summary: 'Update WhatsApp bot & AI configuration', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/admin/whatsapp/faqs': {
      get: { summary: 'List bilingual Hindi/English FAQs', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
      post: { summary: 'Create bilingual FAQ', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/admin/whatsapp/simulate-inbound': {
      post: { summary: 'Admin test harness to simulate inbound WhatsApp text/location through live DB pipeline', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/payments/config': {
      get: { summary: 'Non-secret Razorpay readiness & mode status (test vs live)', responses: { '200': { description: 'OK' } } },
    },
    '/payments/razorpay/webhook': {
      post: { summary: 'Razorpay HMAC-SHA256 verified idempotent webhook', responses: { '200': { description: 'Received' }, '401': { description: 'Invalid signature' } } },
    },
    '/ai/context': {
      get: { summary: 'Role-scoped BANGYA AI companion bootstrap (orders, memories, notifications, logs)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/ai/message': {
      post: { summary: 'Process Hindi/English voice or text utterance through RBAC-guarded AI tools', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/ai/actions/{id}/confirm': {
      post: { summary: 'Confirm or cancel sensitive pending AI actions', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/ai/memories': {
      get: { summary: 'List authenticated user private AI memories', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
      post: { summary: 'Create/upsert user AI memory', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/customer/overview': {
      get: { summary: 'Customer dashboard overview (meals, subscriptions, calendar, notifications, tickets, addresses)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/customer/subscriptions/checkout': {
      post: { summary: 'Atomic 15-day or monthly subscription booking with PostGIS 1 KM & capacity checks', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/customer/orders/one-time': {
      post: { summary: 'Place one-time or Sunday Special order with OTP generation & calendar sync', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/customer/orders/{id}/reschedule': {
      post: { summary: 'Reschedule meal pickup note & sync both calendars', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/customer/orders/{id}/pause': {
      post: { summary: 'Pause upcoming meal & sync both calendars', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/customer/consent': {
      patch: { summary: 'Update WhatsApp and TRAI automated call opt-in consent flags', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/partner/overview': {
      get: { summary: 'Kitchen Partner Studio overview (orders, menu, calendar, ledger, settlements, media)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' }, '403': { description: 'Forbidden' } } },
    },
    '/partner/menu': {
      post: { summary: 'Create live menu item or Sunday Special', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/partner/orders/{id}/status': {
      patch: { summary: 'Update prep status (Mark Ready notifies customer & syncs calendars)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/partner/orders/{id}/verify-pickup': {
      post: { summary: 'Verify single-use 6-digit pickup OTP & record double-entry immutable ledger entries', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/partner/media': {
      post: { summary: 'Queue kitchen photo/walkthrough video for 3D pipeline', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/admin/overview': {
      get: { summary: 'Super Admin platform governance overview (KPIs, users, partners, orders, settlements, audit logs)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' }, '403': { description: 'Forbidden' } } },
    },
    '/admin/kitchens/{id}/status': {
      patch: { summary: 'Approve, reject, or suspend a home kitchen', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/admin/settlements/generate': {
      post: { summary: 'Generate weekly partner payout batches from un-settled ledger entries', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/admin/settlements/{id}/pay': {
      patch: { summary: 'Mark a weekly settlement batch PAID with payout reference', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/chef/directory': {
      get: { summary: 'Public directory of available home chefs and dish pricing rules', responses: { '200': { description: 'OK' } } },
    },
    '/chef/profile': {
      get: { summary: 'Get authenticated chef profile and bookings', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
      post: { summary: 'Create chef-at-home profile for current user', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
      patch: { summary: 'Update chef-at-home profile (commission excluded)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/chef/pricing-rules/{kitchenId}': {
      get: { summary: 'List active chef-at-home dish pricing rules for a kitchen', responses: { '200': { description: 'OK' } } },
    },
    '/chef/bookings/checkout': {
      post: { summary: 'Atomic chef-at-home booking checkout with overlap lock, 1 KM guard & ChefPickupToken', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/chef/bookings': {
      get: { summary: 'List chef bookings scoped to customer, assigned chef, or admin', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/chef/bookings/{id}/status': {
      patch: { summary: 'RBAC-guarded chef booking status transition', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/chef/bookings/{id}/verify-pickup': {
      post: { summary: 'Chef/admin verifies customer single-use 6-digit OTP to complete booking', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
  },
};
