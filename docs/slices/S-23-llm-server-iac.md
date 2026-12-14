# S-23: Self-hosted model server in Canada as code (OpenTofu)

status: ready
depends: []
context:
  - CLAUDE.md
  - docs/recipes.md
  - docs/adr/0013-self-hosted-llm.md
  - docs/adr/0008-canadian-data-residency.md
  - .github/workflows/ci.yml
docs:
  - docs/runbook-llm-server.md
  - docs/architecture.md

## Why
ADR-0013, PRD R21. Client financial data stays in Canada: the AI features call an open model on a
server we run, defined as code so it can be rebuilt with one command. A human runs `tofu apply`.

## Acceptance criteria
- [ ] `infra/llm-server/` holds OpenTofu config for one VM on OVHcloud Public Cloud in Beauharnois, Canada (OpenStack provider), with variables for flavor, model, hostname, admin SSH key and admin CIDR
- [ ] `cloud-init.yaml` installs Docker and runs Ollama bound to `127.0.0.1` only, behind Caddy with automatic HTTPS that rejects requests without `Authorization: Bearer <LLM_API_KEY>`; it pulls the configured model on first boot
- [ ] Security group: 443 and 80 (ACME) from anywhere, 22 only from the admin CIDR; nothing else
- [ ] CI job `infra` runs `tofu fmt -check -recursive infra` and `tofu init -backend=false && tofu validate` in `infra/llm-server`
- [ ] A Vitest contract test reads `cloud-init.yaml` and asserts: Ollama not published on a public interface, Caddy checks the bearer header, no secret literal in the file (the key comes from a variable)
- [ ] `docs/runbook-llm-server.md`: prerequisites, `tofu init/plan/apply`, DNS record for the hostname, smoke test with `curl` against `/v1/chat/completions`, how to change model, how to destroy, cost check

## Implementation notes
- Use `opentofu/setup-opentofu@v1` in CI and pin a `tofu` version you verify exists on its releases page.
- Provider: `terraform-provider-openstack/openstack` pinned with `~>` to a version you verify on the OpenTofu
  registry. Check OVH's docs for the exact Canadian region code (e.g. `BHS5`) and image name (Ubuntu 24.04);
  write what you verified and the date in the runbook. If you cannot verify a value, leave a `TODO(human):` comment
  and list it in the Outcome. Never invent prices: the runbook tells the human where to check them.
- Defaults: flavor `b3-16` (16 GB RAM, CPU-only; batch month-end work tolerates slow responses), model
  `qwen3:8b` (supports tool calls in Ollama). Both are variables.
- The API key is a sensitive variable written into the Caddy environment through cloud-init's `write_files`, mode 0600.
- State: local backend by default, with a comment on moving to a remote backend; add `infra/**/.terraform/`,
  `*.tfstate*` and `*.tfvars` to `.gitignore`.
- Add `infra/llm-server/test/` contract test to the Vitest `include` list only if needed; simplest is
  `packages/provisioner/test/llm-server-iac.test.ts` reading the file by relative URL (like `migrate-workflow.test.ts`).

## Out of scope
- GPUs, autoscaling, multiple regions
- Running `tofu apply` (human)

## Outcome
