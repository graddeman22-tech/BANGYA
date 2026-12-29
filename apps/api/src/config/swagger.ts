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
  },
};
