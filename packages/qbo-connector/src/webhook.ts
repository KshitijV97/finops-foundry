import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifies an Intuit webhook: the `intuit-signature` header is the base64 HMAC-SHA256
 * of the raw request body, keyed with the app's webhook verifier token.
 * Webhooks only tell us *that* something changed; the connector then runs a CDC pull.
 */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  verifierToken: string,
): boolean {
  if (!signatureHeader) return false;
  const expected = createHmac("sha256", verifierToken).update(rawBody).digest();
  const given = Buffer.from(signatureHeader, "base64");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export interface WebhookEntityChange {
  realmId: string;
  entity: string;
  id: string;
  operation: string;
}

interface WebhookPayload {
  eventNotifications?: Array<{
    realmId: string;
    dataChangeEvent?: { entities?: Array<{ name: string; id: string; operation: string }> };
  }>;
}

export function parseWebhook(rawBody: string): WebhookEntityChange[] {
  const payload = JSON.parse(rawBody) as WebhookPayload;
  return (payload.eventNotifications ?? []).flatMap((n) =>
    (n.dataChangeEvent?.entities ?? []).map((e) => ({
      realmId: n.realmId,
      entity: e.name,
      id: e.id,
      operation: e.operation,
    })),
  );
}
