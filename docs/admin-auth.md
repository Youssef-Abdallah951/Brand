# Jia admin authentication (auth-only backend)

This project is still a static frontend storefront. The **only** backend is:

- Supabase Auth (email + password) for `jiastore65@gmail.com`
- One server-side verification function: `api/admin-verify.js`
- One RLS-protected allowlist table: `public.admin_allowlist`

No products, orders, payments, WhatsApp sending, or admin order management use a backend.

---

## 1. Environment variables

Never commit `.env` files. `.env*` is ignored; `.env.example` is committed as a template.

| Variable | Where | Secret? | Purpose |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Browser build | No (public project URL) | Supabase Auth client |
| `VITE_SUPABASE_ANON_KEY` | Browser build | No (anon/publishable key only) | Supabase Auth client |
| `SUPABASE_URL` | Vercel Function only | Server-only | Verify JWT server-side |
| `SUPABASE_ANON_KEY` | Vercel Function only | Server-only | Verify JWT + read RLS allowlist |

**Never use a `service_role` key anywhere in this project.** Do not prefix any privileged value with `VITE_`.

Local example (`.env.local`):

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
```

Use separate values for local development vs Production/Preview in Vercel. The anon key is safe to expose; the server copy simply avoids depending on build-time values.

---

## 2. Supabase project setup

1. Create a Supabase project.
2. **Disable public sign-ups**:
   - Supabase Dashboard → Authentication → Settings → **Allow new users to sign up: OFF**.
   - Also leave all social providers disabled.
   - Optionally enable Auth CAPTCHA for extra brute-force protection.
3. In SQL Editor, run [`supabase/admin_auth.sql`](../supabase/admin_auth.sql). This creates only `public.admin_allowlist` with RLS.
4. Supabase Dashboard → Authentication → Users → **Add user → Create manual user**.
   - Email: `jiastore65@gmail.com`
   - Choose the password privately. It is never placed in source, SQL, `.env`, or this repository.
5. Grant authorization by running this manually in SQL Editor:

```sql
insert into public.admin_allowlist (user_id, email)
select id, lower(email)
from auth.users
where lower(email) = 'jiastore65@gmail.com'
on conflict (email) do update set user_id = excluded.user_id, active = true;

select count(*) from public.admin_allowlist; -- must be 1
```

6. Revoke access to any other user by deleting their row (or simply never adding one):

```sql
delete from public.admin_allowlist
where lower(email) <> 'jiastore65@gmail.com';
```

There is no public initialization endpoint and no sign-up UI.

---

## 3. Authorization model

- Login uses Supabase Auth `signInWithPassword` with email + password.
- The browser then sends the Supabase access token to `POST /api/admin-verify`.
- The server:
  1. Calls Supabase Auth `getUser(token)` to verify the JWT.
  2. Reads `public.admin_allowlist` under the user's own JWT and RLS.
  3. Grants access only when the verified user ID maps to the active row for `jiastore65@gmail.com`.
- Client email checks are never used for authorization.
- No service role key is exposed or used.
- There are no write policies on the allowlist; public privilege escalation is blocked by RLS.
- Any verification failure (missing/invalid token, non-admin user, missing env, network error, rate limit) fails closed.

---

## 4. Routes

| Route | Behavior |
|---|---|
| `/admin/login` | Email + password login, show/hide password, validation, loading, localized errors |
| `/admin` | Protected placeholder; server-verified on every load/refresh |
| `/admin/anything-else` | SPA 404 |
| `/api/admin-verify` | `POST` only; server-side session + allowlist verification |

Logout calls Supabase `signOut({ scope: "global" })`, clears the browser session, and redirects to `/admin/login`.

---

## 5. Deployment to Vercel

1. Import the GitHub repository into Vercel.
2. Framework preset: **Vite**. Build command: `npm run build`. Output: `dist`.
3. Add the four environment variables above under Project Settings → Environment Variables, scoped to Production (and separately to Preview/Development if needed).
4. `vercel.json` keeps the static SPA rewrite but excludes `/api/`, so the function is reachable.
5. Deploy. Static storefront routes work even if Supabase is unavailable; admin access denies instead of bypassing.

Local admin development requires the Vercel function runner:

```bash
npm install
vercel dev
```

`npm run dev` still serves the storefront; without `vercel dev`, `/api/admin-verify` is absent and admin access fails closed by design.

---

## 6. Security notes

- Password handling: Supabase Auth only. No password in frontend code, SQL, environment variables, logs, or git.
- Brute force: Supabase Auth rate limiting (enable CAPTCHA for more); best-effort per-instance limiter on `/api/admin-verify`.
- Open redirects: login always navigates to the fixed `/admin` route; no redirect query parameter is accepted.
- XSS: React escaping plus existing sanitization; no new `dangerouslySetInnerHTML`.
- Session manipulation: JWT verified by Supabase Auth on every admin load; client email ignored.
- Secrets: only anon/publishable keys are used. No service role key, no `SUPABASE_SERVICE_ROLE_KEY`.
- Storefront availability: catalog/checkout/cart remain local and independent of Supabase.

---

## 7. Tests

Run:

```bash
npx tsc -b
npm run lint
npm run build
npm run test:admin-auth
npm run test:admin-ui
```

`test:admin-auth` exercises the real verification function against a mocked Supabase endpoint (valid admin, wrong email, invalid token, missing allowlist row, missing env). `test:admin-ui` drives the real React routes with mocked Supabase/verify responses.

Live tests against the real Supabase project must be performed after setup:

| Test | Expected |
|---|---|
| `/admin` without login | Redirect to `/admin/login` |
| Correct authorized credentials | Access granted |
| Incorrect password | Invalid credentials error |
| Different email | Access denied |
| Another authenticated Supabase user | Access denied |
| Public registration request | Blocked because sign-ups are disabled |
| Privilege escalation attempt | Blocked by RLS / no write policies |
| Logout | Session terminated, redirected to login |
| Refresh `/admin` | Session verified by server |
| Supabase unavailable | Admin denied, storefront unaffected |
