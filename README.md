# BANGYA — *Ghar Jaisa Khana, Har Roz*

BANGYA is a hyper-local, **self-pickup home-style meal subscription marketplace** connecting students, bachelors, PG residents, and working professionals with verified home kitchens strictly within a **1 KM radius**—with zero delivery riders and zero delivery fees.

Founded by **Brijesh Bhardwaj** (*Founder & CEO*) · New Ashok Nagar, New Delhi – 110096, India.

## Tech Stack

- **Monorepo**: `pnpm` workspaces (`packages/shared`, `apps/api`, `apps/web`)
- **Frontend (`apps/web`)**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, TanStack Query, self-hosted `Fraunces` & `Plus Jakarta Sans` fonts, PWA manifest
- **Backend (`apps/api`)**: Node.js 22, Express 4, TypeScript, Prisma ORM, Zod validation, JWT + rotating HTTP-only refresh cookies, bcrypt, Helmet, CORS, rate limiting, Swagger OpenAPI (`/api/docs`)
- **Database**: PostgreSQL 16 + PostGIS 3.4 (strict `ST_DWithin` 1 KM discovery, GiST index, `CHECK` constraints, integer paise accounting, append-only audit log)
- **WhatsApp AI Automation**: Official Meta WhatsApp Business Platform Cloud API (`v21.0`) webhook verification, 24-hour customer service window checks, `STOP`/`START` opt-out compliance, grounded Hindi/English/Hinglish AI adapter (`grounded` / `gemini` / `openai`), bilingual FAQ manager, templates, delivery logs, and human handover inbox
- **Testing**: Vitest + Supertest integration tests against live PostgreSQL + PostGIS

## Project Structure

```text
├── docker-compose.yml              # PostgreSQL 16 + PostGIS 3.4
├── .env.example                    # Complete environment variable template (no secrets)
├── packages/shared/                # Shared constants, Zod schemas & integer paise helpers
└── apps/
    ├── api/                        # Express REST API, Prisma schema, PostGIS constraints & seed
    └── web/                        # Next.js 15 PWA (Customer, Our Story, Contact, Partner, Admin)
```

## Quick Start

```bash
# 1. Start PostgreSQL 16 + PostGIS
docker compose up -d postgres

# 2. Configure environment files (copy from .env.example and set real JWT secrets)
cp .env.example apps/api/.env
# Also create apps/web/.env.local with:
# NEXT_PUBLIC_API_URL=/api/v1
# API_INTERNAL_URL=http://127.0.0.1:4000

# 3. Install dependencies & build shared package
pnpm install
pnpm --filter @bangya/shared build

# 4. Push schema, apply PostGIS constraints & seed pilot data
pnpm --filter @bangya/api exec prisma generate
pnpm --filter @bangya/api exec prisma db push
docker exec -i bangya-postgres psql -U bangya -d bangya < apps/api/prisma/sql/constraints.sql
pnpm --filter @bangya/api db:seed

# 5. Run dev servers (Web :3000, API :4000, Swagger :4000/api/docs)
npm run dev
```

## Verification Commands

```bash
pnpm typecheck
NODE_ENV=test pnpm --filter @bangya/api test
pnpm build
```

## External Credentials Required for Live Production

Set these strictly in server-side `apps/api/.env` (never commit `.env` or expose keys in `NEXT_PUBLIC_*`):
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
- **Meta WhatsApp Cloud API**: `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`
- **Optional AI Provider**: `AI_PROVIDER=gemini` with `GEMINI_API_KEY`, or `AI_PROVIDER=openai` with `OPENAI_API_KEY` (default `grounded` engine runs with zero API cost)
- **Payments (Phase 2)**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
