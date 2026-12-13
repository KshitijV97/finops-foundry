import { exchangeCode } from "@atc/qbo-connector";
import { after } from "next/server";
import { type NextRequest, NextResponse } from "next/server";
import { serverEnv } from "../../../../lib/env.js";
import { OAUTH_STATE_COOKIE, statesMatch } from "../../../../lib/oauth-state.js";
import {
  logger,
  qboAppConfig,
  requestAudit,
  syncTrigger,
  tokenStore,
} from "../../../../lib/server/qbo.js";
import { isOwner, userClient } from "../../../../lib/server/supabase.js";

/**
 * Intuit redirects here after the owner approves access. Verifies the CSRF state, exchanges
 * the code for tokens, stores them in Vault (never in a table) and starts the first sync.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const home = (outcome: string) => {
    const res = NextResponse.redirect(new URL(`/?qbo=${outcome}`, request.url));
    res.cookies.delete({ name: OAUTH_STATE_COOKIE, path: "/api/qbo" });
    return res;
  };

  if (!statesMatch(request.cookies.get(OAUTH_STATE_COOKIE)?.value, params.get("state"))) {
    return home("error");
  }
  if (params.get("error")) return home("denied");
  const code = params.get("code");
  const realmId = params.get("realmId");
  if (!code || !realmId) return home("error");

  const supabase = await userClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !(await isOwner(supabase))) return home("forbidden");

  const origin = request.nextUrl.origin;
  const audit = requestAudit();
  try {
    const tokens = await exchangeCode(qboAppConfig(origin), fetch, code, realmId);
    await tokenStore().save(tokens);
  } catch (e) {
    logger.log("error", "qbo.connect_failed", { error: (e as Error).message });
    return home("error");
  }

  audit.record({
    actor: data.user.id,
    action: "qbo.connected",
    target: serverEnv().target,
    detail: { realmId },
  });
  after(async () => {
    if ("flush" in audit) await audit.flush();
    await syncTrigger(origin)
      .requestSync(realmId)
      .catch((e: Error) => logger.log("error", "qbo.first_sync_failed", { error: e.message }));
  });
  return home("connected");
}
