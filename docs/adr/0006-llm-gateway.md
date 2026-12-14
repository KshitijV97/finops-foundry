# ADR-0006: All LLM calls go through one gateway module

- Status: accepted (amended by ADR-0013: self-hosted model in Canada)
- Date: 2026-11-26

## Context
The AI ATC agent (phase 4) will send financial data to an LLM API, usually hosted outside Canada. Under PIPEDA that is a cross-border transfer needing transparency and safeguards; Quebec's Law 25 is stricter. Not legal advice: confirm with counsel.

## Considered options
1. Call provider SDKs directly from features: quick, but no single place to redact, log or switch providers.
2. One gateway package: redacts identifiers, logs prompt/response to the audit log, enforces zero-retention providers, provider chosen by config.

## Decision
Gateway package (to be built in phase 4). Demo uses synthetic data only. Production: redact before send, disclose in the privacy policy, prefer Canadian-region or self-hosted models for sensitive steps.

## Consequences
AI actions become auditable and replayable. Swapping model vendors is config. Slight latency from redaction.
