# AGENTS.md

## Commands (npm; `package-lock.json` present)
- `npm run dev` — Vite dev server.
- `npm run build` — runs `tsc -b` (project references) then `vite build` (typecheck is part of build).
- `npm run lint` — `oxlint` (config: `.oxlintrc.json`; react + typescript + oxc plugins).
- `npm run preview` — serve production build.
- No test script is configured. `scripts/` holds ad-hoc Node utilities (`*.mjs`/`*.cjs`, e.g. Playwright/sharp helpers) run manually with `node scripts/<file>`; they are not npm scripts.

## Stack / layout
- Vite 8 (`rolldownOptions` in `vite.config.ts`, not Rollup options), React 19, TypeScript `~6.0.2`, Tailwind v4 via `@tailwindcss/vite`.
- App entry: `src/main.tsx` -> `src/App.tsx` (React Router; lazy-loaded pages). Pages in `src/pages/`, shared UI in `src/components/`, state in `src/store/` (`ShopContext.tsx`, `ThemeContext.tsx`), domain/helpers in `src/lib/`, translations in `src/i18n/`.
- `api/admin-login.ts` is a Vercel serverless function (demo/no-Supabase admin auth). `vercel.json` rewrites SPA routes to `index.html` and sets security/cache headers.
- No CI workflows / README / other agent-instruction files were found.

## App behavior & gotchas
- Arabic-first: `index.html` sets `lang="ar" dir="rtl"` and pre-applies theme/lang before paint. i18n is custom (`src/i18n/LanguageContext.tsx` + `translations.ts`), not i18next. Persisted keys: theme `jia-theme` (`light` default), language `lumiere_lang`, cart `lumiere_cart`, wishlist `lumiere_wish`, local orders `jia_orders_v1`.
- Catalog source: `src/store/ShopContext.tsx` loads products/categories/zones from Supabase when configured (`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`), otherwise falls back to seed data in `src/lib/data.ts`. Product images from Supabase are complete public URLs (`product_images.url`) passed through as-is.
- Order creation is currently wired local-only: checkout calls `createOrder` from `src/lib/orders.ts`, which stores the order in browser `localStorage` and does **not** call Supabase. `src/lib/supabase.ts` contains the Supabase order path (`createOrderInSupabase` / RPC fallbacks) but it is not the active checkout path. Do not assume checkout writes to the DB without confirming the current wiring.
- Supabase: `supabase/schema.sql` is the base schema; `supabase/migration-*.sql` are incremental (read headers/order; some depend on earlier migrations). The code expects a `create_order` RPC (manual-payments) and falls back to older RPC/direct-insert paths for legacy DBs. RLS grants anon insert-only for orders/order_items (no select) — see schema/comments in `src/lib/supabase.ts`.
- Env vars: frontend `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (missing anon key breaks Supabase requests; restart dev server after `.env` changes). Demo admin login needs `ADMIN_EMAIL` + `ADMIN_PASSWORD` on the serverless runtime.
- Store constants (WhatsApp number, delivery fees/threshold, hijab defaults) are centralized in `src/lib/config.ts` and `src/lib/siteConfig.ts`; change them there, not in scattered literals. `src/lib/types.ts` is the shared domain model.
