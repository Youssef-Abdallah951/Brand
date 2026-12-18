import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Browser-side Supabase Auth CLIENT ONLY.
// The anon/publishable key is public by design; it grants no admin privileges.
// Authorization is always decided by /api/admin-verify on the server.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isAdminAuthConfigured = Boolean(url && anonKey);

export const adminAuth: SupabaseClient | null = isAdminAuthConfigured
  ? createClient(url as string, anonKey as string, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
      global: { headers: { "X-Client-Info": "jia-admin" } },
    })
  : null;

export type AdminAccessReason = "unauthenticated" | "forbidden" | "unavailable";
export type AdminAccessResult =
  | { ok: true; email: string }
  | { ok: false; reason: AdminAccessReason };

/**
 * Ask the server to verify the Supabase session AND the server-side allowlist.
 * The browser never decides whether a user is an administrator.
 */
export async function verifyAdminAccess(): Promise<AdminAccessResult> {
  if (!adminAuth) return { ok: false, reason: "unavailable" };

  const { data, error } = await adminAuth.auth.getSession();
  if (error || !data.session?.access_token) {
    return { ok: false, reason: "unauthenticated" };
  }

  try {
    const res = await fetch("/api/admin-verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session.access_token}`,
      },
      body: "{}",
      cache: "no-store",
      credentials: "same-origin",
    });

    if (res.status === 200) {
      const payload = (await res.json()) as { allowed?: boolean; email?: string };
      if (payload.allowed === true && payload.email) {
        return { ok: true, email: payload.email };
      }
      return { ok: false, reason: "forbidden" };
    }
    if (res.status === 401) return { ok: false, reason: "unauthenticated" };
    if (res.status === 403) return { ok: false, reason: "forbidden" };
    // 429/5xx/network: fail closed without discarding a recoverable session.
    return { ok: false, reason: "unavailable" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/** Revoke all Supabase Auth refresh sessions for the current user. */
export async function signOutAdmin(): Promise<void> {
  if (!adminAuth) return;
  await adminAuth.auth.signOut({ scope: "global" });
}
