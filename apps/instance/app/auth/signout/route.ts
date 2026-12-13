import { type NextRequest, NextResponse } from "next/server";
import { userClient } from "../../../lib/server/supabase.js";

/** POST only, so a link or image on another site can't sign the user out. */
export async function POST(request: NextRequest) {
  const supabase = await userClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
}
