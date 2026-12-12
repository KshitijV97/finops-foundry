import { type AuditSink, type Logger, silentLogger } from "@atc/core";
import { parseWebhook, verifyWebhookSignature } from "./webhook.js";

/**
 * Port the webhook handler uses to ask for a CDC pull (S-05). Production: `SyncCoalescer`
 * from `@atc/sync-runner` wrapping `runSync`, so bursts collapse and runs never overlap.
 */
export interface CdcTrigger {
  requestSync(realmId: string): Promise<void>;
}

/** Framework-agnostic request: the exact raw body (needed for the HMAC) and a header getter. */
export interface WebhookRequest {
  rawBody: string;
  header(name: string): string | null | undefined;
}

export interface WebhookResponse {
  status: 200 | 400 | 401;
  body: string;
  /**
   * Settles when every triggered pull has finished; never rejects. On serverless hosts pass it
   * to the platform's `waitUntil` so the pull outlives the response. Don't await it before
   * responding: Intuit expects an answer within 3 s.
   */
  background: Promise<void>;
}

export interface QboWebhookHandlerDeps {
  /** The app's webhook verifier token from the Intuit developer portal. */
  verifierToken: string;
  trigger: CdcTrigger;
  audit: AuditSink;
  /** Instance identifier for audit/log context, e.g. "client:acme-construction". */
  target: string;
  logger?: Logger;
  /** Which realms this instance owns; others are acknowledged but ignored. Default: all. */
  acceptRealm?: (realmId: string) => boolean;
}

const done = Promise.resolve();

/**
 * Builds the QBO webhook handler (PRD R4). Verifies `intuit-signature` (401 on mismatch),
 * then requests one CDC pull per realm without awaiting it. Webhook payloads only signal
 * *that* data changed; the data itself always comes from the CDC pull.
 */
export function createQboWebhookHandler(
  deps: QboWebhookHandlerDeps,
): (req: WebhookRequest) => Promise<WebhookResponse> {
  const log = deps.logger ?? silentLogger;
  const accept = deps.acceptRealm ?? (() => true);

  return async (req) => {
    const signature = req.header("intuit-signature") ?? req.header("Intuit-Signature");
    if (!verifyWebhookSignature(req.rawBody, signature, deps.verifierToken)) {
      deps.audit.record({
        actor: "system",
        action: "qbo.webhook.rejected",
        target: deps.target,
        detail: { reason: signature ? "bad_signature" : "missing_signature" },
      });
      log.log("warn", "qbo.webhook.rejected", { target: deps.target });
      return { status: 401, body: "invalid signature", background: done };
    }

    let changes: ReturnType<typeof parseWebhook>;
    try {
      changes = parseWebhook(req.rawBody);
    } catch {
      log.log("warn", "qbo.webhook.malformed", { target: deps.target });
      return { status: 400, body: "malformed payload", background: done };
    }

    const realms = [...new Set(changes.map((c) => c.realmId))];
    const accepted = realms.filter(accept);
    deps.audit.record({
      actor: "system",
      action: "qbo.webhook.received",
      target: deps.target,
      detail: { realms: realms.length, accepted: accepted.length, entities: changes.length },
    });

    const pulls = accepted.map((realmId) =>
      deps.trigger.requestSync(realmId).catch((e: unknown) => {
        log.log("error", "qbo.webhook.sync_failed", {
          target: deps.target,
          realmId,
          error: e instanceof Error ? e.message : String(e),
        });
      }),
    );
    const background = Promise.all(pulls).then(() => undefined);
    return { status: 200, body: "ok", background };
  };
}
