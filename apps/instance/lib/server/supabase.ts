import { createServerClient } from "@supabase/ssr";
import { type SupabaseClient, createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { publicEnv, serverEnv } from "../env.js";

/**
 * Supabase client acting as the signed-in user: every query goes through RLS, so a member
 * only ever sees their own instance's data with the role they were granted.
 */
export async function userClient(): Promise<SupabaseClient> {
  const env = publicEnv();
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component, where cookies are read-only; middleware refreshes them.
        }
      },
    },
  });
}

/**
 * Service-role client: bypasses RLS. Only for server code that must write sync data, Vault
 * secrets and audit rows. Never pass it, or anything it returns unfiltered, to the browser.
 */
export function adminClient(): SupabaseClient {
  const env = serverEnv();
  return createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** True when the signed-in user is an owner of this instance (`is_member('owner')`). */
export async function isOwner(client: SupabaseClient): Promise<boolean> {
  const { data, error } = await client.rpc("is_member", { min_role: "owner" });
  return !error && data === true;
}
