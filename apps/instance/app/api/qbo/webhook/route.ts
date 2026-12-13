import { createQboWebhookHandler } from "@atc/qbo-connector";
import { after } from "next/server";
import type { NextRequest } from "next/server";
import { serverEnv } from "../../../../lib/env.js";
import { logger, requestAudit, syncTrigger } from "../../../../lib/server/qbo.js";

export const runtime = "nodejs";

/**
 * Intuit's change notifications (S-05). Public route: authenticated by HMAC signature over
 * the exact raw body, so the body is read as text before any parsing. The CDC pull runs
 * after the response via `after()`, keeping the reply well under Intuit's 3 s limit.
 */
export async function POST(request: NextRequest) {
  const env = serverEnv();
  const audit = requestAudit();
  const handle = createQboWebhookHandler({
    verifierToken: env.qbo.webhookVerifier,
    trigger: syncTrigger(request.nextUrl.origin),
    audit,
    logger,
    target: env.target,
  });
  const res = await handle({
    rawBody: await request.text(),
    header: (name) => request.headers.get(name),
  });
  after(async () => {
    await res.background;
    if ("flush" in audit) await audit.flush();
  });
  return new Response(res.body, { status: res.status });
}
