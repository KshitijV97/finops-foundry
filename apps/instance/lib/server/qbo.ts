import { MemoryAuditSink, jsonLogger } from "@atc/core";
import { type QboAppConfig, QboConnector, type QboTokens } from "@atc/qbo-connector";
import {
  QBO_CDC_MAX_AGE_MS,
  SupabaseAuditSink,
  SupabaseSyncStore,
  SupabaseVaultTokenStore,
  SyncCoalescer,
  runSync,
} from "@atc/sync-runner";
import { serverEnv } from "../env.js";
import { adminClient } from "./supabase.js";

const logger = jsonLogger();

export function qboAppConfig(origin: string): QboAppConfig {
  const env = serverEnv();
  return {
    clientId: env.qbo.clientId,
    clientSecret: env.qbo.clientSecret,
    environment: env.qbo.environment,
    redirectUri: env.qbo.redirectUri ?? `${origin}/api/qbo/callback`,
  };
}

export function tokenStore() {
  return new SupabaseVaultTokenStore<QboTokens>(adminClient());
}

/** One sync for the realm whose tokens are stored. Throws on failure (the coalescer logs it). */
async function syncRealm(realmId: string, origin: string): Promise<void> {
  const env = serverEnv();
  const db = adminClient();
  const tokens = new SupabaseVaultTokenStore<QboTokens>(db);
  const stored = await tokens.load();
  if (!stored || stored.realmId !== realmId) {
    // A webhook for a company this instance is not connected to: nothing to do.
    logger.log("info", "qbo.sync.skipped_unknown_realm", { target: env.target, realmId });
    return;
  }
  const audit = new SupabaseAuditSink(db);
  const connector = new QboConnector({
    config: qboAppConfig(origin),
    tokens,
    fetch,
    audit,
    logger,
    target: env.target,
  });
  const result = await runSync({
    connector,
    store: new SupabaseSyncStore(db),
    audit,
    logger,
    target: env.target,
    maxCursorAgeMs: QBO_CDC_MAX_AGE_MS,
  });
  for (const e of await audit.flush())
    logger.log("error", "audit.write_failed", { error: e.message });
  if (!result.ok) throw result.error;
}

// One coalescer per server process, so overlapping requests share runs (ADR-0010).
let coalescer: SyncCoalescer | undefined;
let coalescerOrigin = "";

export function syncTrigger(origin: string): SyncCoalescer {
  if (!coalescer || coalescerOrigin !== origin) {
    coalescerOrigin = origin;
    coalescer = new SyncCoalescer((realmId) => syncRealm(realmId, origin));
  }
  return coalescer;
}

/** Audit sink for request handlers; falls back to memory if the service key is absent. */
export function requestAudit(): SupabaseAuditSink | MemoryAuditSink {
  try {
    return new SupabaseAuditSink(adminClient());
  } catch {
    return new MemoryAuditSink();
  }
}

export { logger };
