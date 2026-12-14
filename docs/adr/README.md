# Architecture Decision Records

MADR-style. Add new ones with `/adr <title>`.

- [ADR-0001: Monorepo with pnpm workspaces and TypeScript](0001-monorepo-pnpm-typescript.md): accepted
- [ADR-0002: One instance per client, one codebase](0002-one-instance-per-client.md): accepted, amended by ADR-0011
- [ADR-0003: Shared Connector contract, QuickBooks first](0003-connector-contract.md): accepted
- [ADR-0004: Fixture-first testing, no network in tests](0004-fixture-first-testing.md): accepted
- [ADR-0005: Provision with platform APIs behind ports](0005-provisioning-via-platform-apis.md): accepted
- [ADR-0006: All LLM calls go through one gateway module](0006-llm-gateway.md): accepted
- [ADR-0007: Mechanical software factory with Claude Code](0007-mechanical-software-factory.md): accepted
- [ADR-0008: Canadian data residency by default](0008-canadian-data-residency.md): accepted
- [ADR-0009: Advance the sync cursor only after persisting; Vault via RPCs](0009-cursor-after-persist-and-vault-rpc.md): accepted
- [ADR-0010: Coalesce webhook-triggered syncs in process, not in a database queue](0010-coalesce-webhook-syncs-in-process.md): accepted
- [ADR-0011: One shared app, deployed once per client (amends ADR-0002)](0011-one-shared-app-deployed-per-client.md): accepted
- [ADR-0012: Security baseline as code, and no default grants to `anon`](0012-security-baseline-as-code.md): accepted
- [ADR-0013: Self-hosted open model in Canada behind an OpenAI-compatible API](0013-self-hosted-llm.md): accepted
- [ADR-0014: OpenCode with DeepSeek V4.1 Flash implements slices; Claude plans and reviews](0014-opencode-deepseek-implementer.md): accepted
