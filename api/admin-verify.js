import { createClient } from "@supabase/supabase-js";

export const config = { runtime: "nodejs" };

// Exactly one authorized administrator. This lives only on the server.
const ADMIN_EMAIL = "jiastore65@gmail.com";

// Best-effort, per-instance limiter for this verification endpoint.
// Supabase Auth additionally rate-limits login attempts; see docs/admin-auth.md.
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX = 60;
const buckets = new Map();

function clientIp(req) {
  const fwd = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim();
  return fwd || String(req.headers["x-real-ip"] ?? "") || "unknown";
}

function rateLimited(ip) {
  const now = Date.now();
  const hit = buckets.get(ip) ?? { start: now, count: 0 };
  if (now - hit.start > RATE_WINDOW_MS) {
    hit.start = now;
    hit.count = 0;
  }
  hit.count += 1;
  buckets.set(ip, hit);
  if (buckets.size > 5000) {
    for (const [key, value] of buckets) {
      if (now - value.start > RATE_WINDOW_MS) buckets.delete(key);
    }
  }
  return hit.count > RATE_MAX;
}

function bearer(req) {
  const value = String(req.headers.authorization ?? "");
  const match = /^Bearer\s+(.+)$/i.exec(value);
  return match?.[1]?.trim() ?? "";
}

function sameOrigin(req) {
  const origin = String(req.headers.origin ?? "");
  const host = String(req.headers.host ?? "");
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function send(res, status, body, extra = {}) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  for (const [key, value] of Object.entries(extra)) res.setHeader(key, value);
  return res.status(status).json({ allowed: false, ...body });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return send(res, 405, { reason: "method" }, { Allow: "POST" });
  }
  if (!sameOrigin(req)) return send(res, 403, { reason: "origin" });
  if (rateLimited(clientIp(req))) {
    return send(res, 429, { reason: "rate_limited" }, { "Retry-After": "60" });
  }

  const token = bearer(req);
  if (!token) return send(res, 401, { reason: "unauthenticated" });

  // Prefer server-only names; fall back to VITE_ names for local dev convenience.
  // Both must point to the same Supabase project as the client.
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return send(res, 503, { reason: "unavailable" });

  const authOptions = {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "X-Client-Info": "jia-admin-verify" } },
  };

  // 1) Verify the JWT with Supabase Auth. Never trust client-supplied email.
  const authClient = createClient(url, anonKey, authOptions);
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user?.email) {
    return send(res, 401, { reason: "unauthenticated" });
  }
  const email = data.user.email.toLowerCase();
  if (email !== ADMIN_EMAIL) return send(res, 403, { reason: "forbidden" });

  // 2) Authorize against the RLS-protected allowlist using the user's own JWT.
  //    No write policies exist, so a user cannot grant themselves admin access.
  const dataClient = createClient(url, anonKey, {
    ...authOptions,
    global: {
      headers: {
        "X-Client-Info": "jia-admin-verify",
        Authorization: `Bearer ${token}`,
      },
    },
  });
  const { data: row, error: allowError } = await dataClient
    .from("admin_allowlist")
    .select("user_id, email, active")
    .eq("user_id", data.user.id)
    .eq("email", ADMIN_EMAIL)
    .eq("active", true)
    .maybeSingle();

  if (allowError) return send(res, 503, { reason: "unavailable" });
  if (!row || !row.active || row.email.toLowerCase() !== ADMIN_EMAIL) {
    return send(res, 403, { reason: "forbidden" });
  }

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  return res.status(200).json({ allowed: true, email });
}
