import { authorizationUrl } from "@atc/qbo-connector";
import { type NextRequest, NextResponse } from "next/server";
import { OAUTH_STATE_COOKIE, newOAuthState } from "../../../../lib/oauth-state.js";
import { qboAppConfig } from "../../../../lib/server/qbo.js";
import { isOwner, userClient } from "../../../../lib/server/supabase.js";

/** Starts the QuickBooks OAuth flow. Owners only; the state cookie guards the callback. */
export async function GET(request: NextRequest) {
  const supabase = await userClient();
  if (!(await isOwner(supabase))) {
    return NextResponse.redirect(new URL("/?qbo=forbidden", request.url));
  }
  const state = newOAuthState();
  const response = NextResponse.redirect(
    authorizationUrl(qboAppConfig(request.nextUrl.origin), state),
  );
  response.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/qbo",
    maxAge: 600,
  });
  return response;
}
