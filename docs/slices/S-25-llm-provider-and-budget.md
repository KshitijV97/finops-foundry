# S-25: Self-hosted LLM provider adapter and monthly token budget

status: ready
depends: [S-16]
context:
  - CLAUDE.md
  - docs/recipes.md
  - docs/adr/0013-self-hosted-llm.md
  - packages/llm-gateway/src/index.ts
  - packages/llm-gateway/src/types.ts
  - packages/llm-gateway/src/gateway.ts
  - packages/provisioner/test/adapters.test.ts
docs:
  - packages/llm-gateway/README.md
  - docs/architecture.md

## Why
ADR-0013, PRD R15. Calls go to a self-hosted open model in Canada through the OpenAI-compatible
chat API that both Ollama and vLLM serve. Every instance has a monthly token budget.

## Acceptance criteria
- [ ] `openAiCompatibleProvider({ baseUrl, apiKey, fetch })` implements `LlmProvider`, including tool calls; tested only with recorded synthetic fixtures (recipe R5)
- [ ] `gatewayConfigFromEnv(env)` reads `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_MONTHLY_TOKEN_BUDGET`; errors name missing variables, never values
- [ ] Migration adds `llm_usage` (one row per month) and a service-role-only `llm_usage_add` function; pgTAP covers RLS and grants (recipe R3)
- [ ] With a budget configured, a call when this month's used tokens ≥ budget returns an error Result without calling the provider, and is audited as `llm.budget_exceeded`; successful calls add their tokens

## Implementation notes
**Adapter (`src/openai-compatible.ts`)**
- `POST {baseUrl}/chat/completions`, headers `Authorization: Bearer <apiKey>`, `Content-Type: application/json`.
- Body: `{ model, messages, tools? }` where messages = `[{ role: "system", content: system }, ...mapped]`:
  user → `{ role: "user", content }`; assistant → `{ role: "assistant", content, tool_calls: [{ id, type: "function",
  function: { name, arguments: JSON.stringify(args) } }] }` (omit `tool_calls` when none);
  tool → `{ role: "tool", tool_call_id, content }`. Tools → `[{ type: "function", function: { name, description, parameters } }]`.
- Response: `choices[0].message.content` (may be null → ""), `choices[0].message.tool_calls[]` (parse
  `function.arguments` JSON; on parse failure throw `Error("model returned invalid tool arguments")`),
  `usage.prompt_tokens` / `usage.completion_tokens`, `model`.
- Non-2xx → throw `Error("LLM HTTP <status>")` (no body text: it may echo the prompt).
- Fixtures `test/fixtures/openai-chat-text.json`, `openai-chat-tool-call.json`: synthetic, in the exact OpenAI shape.

**Budget**
- Migration `llm_usage (month date primary key, input_tokens bigint not null default 0, output_tokens bigint not null default 0)`;
  RLS on; select policy `is_member('advisor')`; no write policies.
- `create function public.llm_usage_add(p_month date, p_input bigint, p_output bigint) returns void language sql
  security definer set search_path = ''` doing an `insert … on conflict (month) do update set … = … + excluded…`;
  revoke from public, anon, authenticated; grant to service_role.
- `BudgetStore { used(month: string): Promise<number>; add(month: string, input: number, output: number): Promise<void> }`
  with `MemoryBudgetStore` and `SupabaseBudgetStore` (select from table / `rpc("llm_usage_add")`). Month key `YYYY-MM-01`
  from the injected clock (UTC).
- `GatewayOptions` gains `budget?: { store: BudgetStore; monthlyTokens: number }`. Check before the provider call;
  add `inputTokens + outputTokens` after a successful call.

**Tests**: text response maps; tool-call response maps and parses arguments; request body shape (system first,
tool messages, tools array); HTTP 500 → error Result through the gateway; env parsing (missing → names listed);
budget exceeded → provider not called + audit; budget ok → `add` called with the usage.

## Out of scope
- Hosting the model server (S-23)
- Streaming, embeddings

## Outcome
