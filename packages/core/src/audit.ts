/**
 * Audit events (ADR-0002, security & audit section).
 * Every unit emits these through an injected sink; production writes them to the
 * append-only `audit_log` table, tests collect them in memory.
 */
export interface AuditEvent {
  at: string; // ISO-8601 UTC
  actor: string; // user id, "system", or "agent:<name>"
  action: string; // dotted verb, e.g. "qbo.sync.completed", "provision.step.applied"
  target: string; // what was acted on, e.g. "client:acme-construction"
  detail?: Record<string, unknown>;
}

export interface AuditSink {
  record(event: Omit<AuditEvent, "at">): void;
}

export class MemoryAuditSink implements AuditSink {
  readonly events: AuditEvent[] = [];
  constructor(private readonly now: () => Date = () => new Date()) {}
  record(event: Omit<AuditEvent, "at">): void {
    this.events.push({ at: this.now().toISOString(), ...event });
  }
}
