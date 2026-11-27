/**
 * Structured JSON logger. One line per event, so Vercel/Supabase log drains (and later an
 * OpenTelemetry collector) can parse it without extra tooling. Never log secrets or PII:
 * `redact` masks known sensitive keys before writing.
 */
export type Level = "debug" | "info" | "warn" | "error";

export interface Logger {
  log(level: Level, msg: string, fields?: Record<string, unknown>): void;
}

const SENSITIVE = /token|secret|password|authorization|sin|account_number/i;

export function redact(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(fields).map(([k, v]) => [k, SENSITIVE.test(k) ? "[REDACTED]" : v]),
  );
}

export function jsonLogger(write: (line: string) => void = (l) => console.log(l)): Logger {
  return {
    log(level, msg, fields = {}) {
      write(JSON.stringify({ ts: new Date().toISOString(), level, msg, ...redact(fields) }));
    },
  };
}

export const silentLogger: Logger = { log() {} };
