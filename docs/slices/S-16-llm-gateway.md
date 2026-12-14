# S-16: LLM gateway core: one audited, redacting entry point

status: ready
depends: [S-04]
context:
  - CLAUDE.md
  - docs/recipes.md
  - docs/adr/0006-llm-gateway.md
  - docs/adr/0013-self-hosted-llm.md
  - packages/core/src/index.ts
  - packages/core/src/audit.ts
  - packages/core/src/result.ts
docs:
  - packages/llm-gateway/README.md
  - docs/architecture.md

## Why
ADR-0006, ADR-0013, PRD R15. Every AI feature calls models through one audited, redacting module.
The real provider adapter and the monthly budget are S-25.

## Acceptance criteria
- [ ] New package `@atc/llm-gateway` (recipe R1) with an `LlmProvider` port and `createGateway(...).complete({ system, messages, tools })` supporting tool calls
- [ ] Redacts before sending (emails, phone numbers, SIN, bank/account numbers, configured customer/vendor names) with stable placeholders, and restores them in the response; unit-tested both ways
- [ ] One audit event per call: model, provider, token counts, SHA-256 of the redacted request, tool-call names; never the raw prompt
- [ ] `FakeProvider` for tests: scripted responses, records the (redacted) requests it received
- [ ] Provider errors come back as an error `Result`, never thrown

## Implementation notes
**Types (`src/types.ts`)**
```ts
export interface ToolSpec { name: string; description: string; parameters: Record<string, unknown> } // JSON Schema object
export interface ToolCall { id: string; name: string; arguments: Record<string, unknown> }
export type LlmMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[] }
  | { role: "tool"; toolCallId: string; content: string };
export interface CompletionRequest { system: string; messages: LlmMessage[]; tools?: ToolSpec[] }
export interface CompletionResponse {
  content: string; toolCalls: ToolCall[]; model: string;
  usage: { inputTokens: number; outputTokens: number };
}
export interface LlmProvider {
  readonly name: string;
  complete(req: CompletionRequest & { model: string }): Promise<CompletionResponse>;
}
```
**Redaction (`src/redact.ts`)**: `createRedactor(names: string[])` → `{ redact(text): string; restore(text): string }`.
- Apply in this order, so longer patterns win: names (case-insensitive, whole word, longest first), emails,
  phones `(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}`, SIN `\b\d{3}[ -]?\d{3}[ -]?\d{3}\b`,
  account numbers `\b\d{7,17}\b`.
- Placeholders `[NAME_1]`, `[EMAIL_1]`, `[PHONE_1]`, `[SIN_1]`, `[ACCOUNT_1]`, numbered per kind. The same value
  maps to the same placeholder for the redactor's lifetime (one redactor per `complete` call).
- `restore` replaces placeholders back; unknown placeholders are left as is.
- Money amounts like `42375.00` or `$1,200` must NOT be redacted (test this: the close agent needs amounts).

**Gateway (`src/gateway.ts`)**
```ts
export interface GatewayOptions {
  provider: LlmProvider; model: string; audit: AuditSink; target: string; actor: string; // "agent:<name>"
  redactNames?: string[]; now?: () => Date;
}
export function createGateway(opts: GatewayOptions): {
  complete(req: CompletionRequest): Promise<Result<CompletionResponse, Error>>;
};
```
- Redact `system`, every message `content`, and tool-call `arguments` (JSON-stringify, redact, JSON-parse).
- Restore `content` and every tool-call `arguments` in the response.
- Audit: `audit.record({ actor, action: "llm.complete", target, detail: { provider, model, inputTokens, outputTokens,
  requestSha256, toolCalls: names[] } })` with `requestSha256` from `node:crypto` over the JSON of the redacted
  request. On error, record `llm.failed` with `detail.error` (message only).

**FakeProvider (`src/fake.ts`)**: `new FakeProvider(responses: CompletionResponse[])`; `complete` shifts the next
scripted response (throws `Error("FakeProvider: no scripted response left")` when empty, which the gateway turns into an
error Result); `requests` holds every request received.

**Tests (write first)**: redact/restore round trip for each kind; amounts untouched; same email twice → same
placeholder; the provider only ever sees redacted text (assert on `FakeProvider.requests`); the response is restored;
tool-call arguments are redacted and restored; audit detail has the hash and no raw text (assert the audit JSON
contains no email); provider throws → `{ ok: false }` and `llm.failed` audited.

## Out of scope
- Real provider adapters and token budget (S-25)
- Streaming

## Outcome
