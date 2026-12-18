import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Public/browser Supabase client for storefront READ-ONLY catalog access.
// Uses only the public anon/publishable key. No service role key. No secrets.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url as string, anonKey as string, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: { headers: { "X-Client-Info": "jia-storefront" } },
    })
  : null;
