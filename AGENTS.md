# AGENTS.md

## Commands (npm; `package-lock.json` present)
- `npm run dev` — Vite dev server (storefront; admin API requires `vercel dev`).
- `npm run build` — runs `tsc -b` (project references) then `vite build` (typecheck is part of build).
- `npm run lint` — `oxlint` (config: `.oxlintrc.json`; react + typescript + oxc plugins).
- `npm run preview` — serve production build.
- `npm run test:admin-auth` — mocked Supabase tests for `api/admin-verify.js`.
- `npm run test:admin-ui` — Playwright route tests for `/admin/login` and `/admin` (requires a running preview with mock env values).
- `scripts/` also holds ad-hoc Node utilities (`*.mjs`/`*.cjs`, e.g. Playwright/sharp helpers) run manually with `node scripts/<file>`.

## Stack / layout
- Vite 8 (`rolldownOptions` in `vite.config.ts`, not Rollup options), React 19, TypeScript `~6.0.2`, Tailwind v4 via `@tailwindcss/vite`.
- App entry: `src/main.tsx` -> `src/App.tsx` (React Router; lazy-loaded pages). Pages in `src/pages/`, shared UI in `src/components/`, state in `src/store/` (`ShopContext.tsx`, `ThemeContext.tsx`), domain/helpers in `src/lib/`, translations in `src/i18n/`.
- Static Vite storefront with one auth-only backend: Supabase Auth + `api/admin-verify.js` + RLS allowlist in `supabase/admin_auth.sql` (see `docs/admin-auth.md`). `vercel.json` rewrites SPA routes to `index.html`, excludes `/api/`, and sets security/cache headers.
- No CI workflows / README / other agent-instruction files were found.

## App behavior & gotchas
- English is the default language on first visit; Arabic is available via the language switcher. The selected language is persisted in `localStorage` (`lumiere_lang`). `index.html` sets `lang="en" dir="ltr"` and pre-applies theme/lang before paint. i18n is custom (`src/i18n/LanguageContext.tsx` + `translations.ts`), not i18next. Persisted keys: theme `jia-theme` (`light` default), language `lumiere_lang`, cart `lumiere_cart`, wishlist `lumiere_wish`, local orders `jia_orders_v1`.
- Catalog source: `src/store/ShopContext.tsx` uses local seed data from `src/lib/data.ts` (no remote catalog fetch).
- Order creation is frontend-only: checkout calls `createOrder` from `src/lib/orders.ts`, which generates an order reference and stores the order in browser `localStorage` only (browser-local convenience, not shared/central/permanent). There is no server-side order persistence.
- WhatsApp click-to-chat is used for order/contact handoff (`wa.me` link with prefilled text). No WhatsApp API/server-side integration.
- Admin auth is the only Supabase use: browser `signInWithPassword`, server `getUser(token)` + RLS allowlist check; only `jiastore65@gmail.com` can be admin. No sign-up UI, no service role key, no `VITE_` secrets. Admin access fails closed if Supabase is unavailable; storefront remains independent.
- Store constants (WhatsApp number, delivery fees/threshold) are centralized in `src/lib/config.ts` and `src/lib/siteConfig.ts`; change them there, not in scattered literals. `src/lib/types.ts` is the shared domain model.
