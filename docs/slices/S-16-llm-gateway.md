# S-16: LLM gateway package

status: ready
depends: [S-04]
context:
  - CLAUDE.md
  - docs/adr/0006-llm-gateway.md
  - packages/core/src/audit.ts
  - packages/core/src/logger.ts
docs:
  - docs/architecture.md
  - packages/llm-gateway/README.md

## Why
ADR-0006, PRD R15. Every AI feature calls models through one audited, redacting module.

## Acceptance criteria
- [ ] New package `@atc/llm-gateway` with a `LlmProvider` port and `complete({ system, messages, tools })` that supports tool calls
- [ ] Redacts before sending: emails, phone numbers, SIN, bank/account numbers, and configured customer/vendor names replaced with stable placeholders, restored in the response; unit-tested both ways
- [ ] Writes an audit event per call (model, token counts, redacted prompt hash, tool calls), never the raw prompt
- [ ] Provider and model chosen by config; a fake provider for tests; one real provider adapter tested with recorded fixtures only
- [ ] Per-instance monthly token budget; calls over budget return an error Result

## Out of scope
- Agents and prompts (S-17, S-18)
- Self-hosted models (record as an ADR option only)

## Outcome
