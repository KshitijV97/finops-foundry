"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNextPath } from "../../lib/routes.js";
import { logger } from "../../lib/server/qbo.js";
import { userClient } from "../../lib/server/supabase.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Sends a magic sign-in link. Only invited users can sign in (`shouldCreateUser: false`).
 * The response is the same whether or not the address is known, so it can't be used to
 * discover who has access.
 */
export async function sendMagicLink(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  if (!EMAIL.test(email)) redirect("/login?error=email");

  const next = safeNextPath(String(formData.get("next") ?? "/"));
  const origin = (await headers()).get("origin") ?? "";
  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", next);

  const supabase = await userClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: callback.toString() },
  });
  if (error) logger.log("warn", "auth.magic_link_failed", { status: error.status ?? null });
  redirect("/login?sent=1");
}
