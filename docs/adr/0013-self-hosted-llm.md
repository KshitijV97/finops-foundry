# ADR-0013: Self-hosted open model in Canada behind an OpenAI-compatible API (amends ADR-0006)

- Status: accepted
- Date: 2026-12-14

## Context
The AI features (anomaly explanations, month-end close assistant) send client financial data to a model.
ADR-0006 put every call behind one redacting gateway and preferred Canadian-region or self-hosted models.
ADR-0008 keeps client data in Canada. The founder prefers cheap, self-hosted open-source software
managed as code.

## Considered options
1. **Self-hosted open model (Ollama or vLLM) on a Canadian VM, OpenAI-compatible API.**
   - Pros: data stays in Canada and on infrastructure we control. One adapter covers Ollama, vLLM and
     llama.cpp. Fixed monthly cost, and the VM is rebuilt from OpenTofu.
   - Cons: smaller models are weaker at tool use. CPU inference is slow, which is acceptable for batch
     month-end work but not for chat. We patch and run the server ourselves.
2. **Hosted frontier API (e.g. Anthropic) with redaction.**
   - Pros: best quality and nothing to run.
   - Cons: data leaves Canada (PIPEDA transparency, Law 25 for Quebec clients); usage-based cost.
3. **Both, chosen per instance.**
   - Pros: flexible.
   - Cons: two adapters, two evaluation runs, more configuration per client.

## Decision
Option 1. The gateway (S-16) talks to any OpenAI-compatible `/v1/chat/completions` endpoint (S-25).
The server is one OVHcloud Public Cloud VM in Beauharnois, Canada, running Ollama behind Caddy (HTTPS
plus a bearer key), defined in `infra/llm-server` (S-23). The default model is `qwen3:8b`, CPU-only.
Redaction stays on even though data stays in Canada (defence in depth, and the option of switching
providers later).

## Consequences
- Option 2 or 3 remains possible later as a second adapter behind the same `LlmProvider` port, decided
  per instance after the S-30 evaluation.
- The close agent is designed for batch runs (minutes are fine). Its checklist only keeps items that
  cite tool results (S-29), which limits the damage a weaker model can do.
- The model server needs patching and a monthly cost check (runbook `docs/runbook-llm-server.md`).
