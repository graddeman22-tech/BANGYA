# BANGYA — Phase 3 UI System Foundation

## Design direction (locked)
- **Base:** warm off-white canvas `#fbf9f6` + pure white surfaces — minimal food-tech, not heavy/dark.
- **Accent:** terracotta brand scale `#c2410c` … `#431407` (Tailwind `brand`).
- **Supporting hues:** sage green (verification/trust), turmeric amber (Sunday Special), stone ink (text).
- **Typography:** Fraunces (display/serif) + Plus Jakarta Sans (body/sans), self-hosted via `@fontsource/*`.
- **Motion:** GSAP + ScrollTrigger, Motion (Framer), Lenis smooth scroll, Three.js 3D thali/kitchen scenes — all lazy-loaded via `next/dynamic` (ssr:false) to keep bundle light.
- **Icons:** lucide-react (2000+ SVGs, no emoji-as-markers).
- **Data fetching:** TanStack Query 5 with centralized `apiRequest` wrapper.

## Token system
Tailwind config (`apps/web/tailwind.config.ts`) extends theme with:
- `brand` (50–900), `canvas`, `surface`, `sand`, `line`, `ink` (DEFAULT/muted/soft), `sage` (50/100/600/700), `turmeric` (50/100/700).
- `fontFamily.display` → Fraunces, `sans` → Plus Jakarta Sans.
- `boxShadow.warm`, `warm-lg`; `borderRadius.2xl/3xl`.

CSS tokens live in `apps/web/src/app/globals.css` (`:root` `--color-*` + `--font-*`).

## Component inventory

### Primitives (`components/ui/`)
- `Button` — 5 variants (primary/secondary/outline/ghost/danger), 3 sizes, loading state.
- `Input` — label, error, hint, forwarded ref.
- `Badge` + `DietDot` — diet-type indicator (VEG/NON_VEG).
- `BrandMark` — SVG logo (terracotta thali).
- `States` — `KitchenCardSkeleton`, `EmptyState`, `ErrorState`.

### Layout (`components/layout/`)
- `Navbar` — sticky header, responsive mobile menu, role-aware workspace link.
- `Footer` — 4-col grid, founder/contact/office from `usePublicConfig`.
- `MobileBottomNav` — bottom tab bar (mobile).
- `RoleWorkspaceShell` — (removed in latest commit).

### Domain (`components/kitchen/`)
- `KitchenCard` — discovered-kitchen card with distance, rating, slots, capacity, price, Sunday Special badge.

### Motion / 3D (`components/motion/`, `components/3d/`, `components/ai/`)
- `HeroThali3D`, `KineticHeadline`, `MagneticWrap`, `SpotlightCard`, `MarqueeStrip`, `SmoothScrollProvider`.
- `FoodViewer3D` (360° meal card), `KitchenScene3D` (kitchen walkthrough).
- `AvatarScene3D`, `VoiceWaveform` (BANGYA voice AI companion).

### Providers (`components/providers/`)
- `AppProviders` — TanStack Query + auth + theme.
- `AuthProvider` — JWT session + refresh rotation.

### WhatsApp (`components/whatsapp/`)
- `FloatingWhatsAppButton` — click-to-chat.

## Screens (routes)
- `/` — Home (discovery, filters, 3D hero, plans, partner CTA).
- `/kitchens`, `/kitchens/[slug]` — listing + detail with slots/menu/allergens.
- `/dashboard` — customer meal calendar, remaining-days tracker, OTP/QR pickup.
- `/partner` — partner dashboard (menus, capacity, orders, OTP verify, ledger).
- `/admin`, `/admin/whatsapp` — admin consoles (metrics, KYC, settlements, WhatsApp inbox).
- `/ai` — scoped voice AI companion.
- `/explore-3d` — 3D kitchen tour.
- `/our-story`, `/contact`, `/login`, `/register`.

## License compliance (Phase 2 guidance applied)
- Reused only permissive libs already in `package.json` (MIT/Apache-2.0): react-three-fiber, motion, shadcn patterns, lucide.
- GPL-3.0 `vendure-eats` — **not copied**; reference-only.
- Amber repos (no/NOASSERTION license) — **reference-only** until LICENSE file inspected.
- Baileys/WPPConnect — isolated experimental sandbox only (ToS/ban risk).

## Gaps / next steps (not built yet)
- No dedicated `chef_profiles`, `kitchen_3d_assets`, `dish_pricing_rules`, `chef_bookings`, `agent_events` UI surfaces (Model B — chef-at-home bookings) — deferred to Phase 4+.
- No design-token documentation in code comments beyond Tailwind config (this doc fills that).
- No Storybook/chromatic setup; component variants are ad-hoc Tailwind strings.
- Dark mode: Tailwind config has no `darkMode` strategy; globals.css uses light-only tokens. Dark theme is out of scope for v1 (single warm-light look by design).

## Phase 3 status: COMPLETE (UI foundation intact, no routes modified)
