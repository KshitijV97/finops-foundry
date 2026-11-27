# ADR-0004: Fixture-first testing, no network in tests

- Status: accepted
- Date: 2026-11-26

## Context
Tests must be deterministic, free, and fast enough to run on every agent turn. Live sandbox calls are slow, rate-limited and need secrets.

## Considered options
1. Test against the live QBO sandbox: realistic, but flaky, slow, needs secrets in CI.
2. Record real sandbox responses once into fixtures, inject `fetch`, assert on calls. Realistic and deterministic.
3. Hand-written mocks of internal functions: fast, but tests the mocks.

## Decision
Every unit takes `fetch` (or a port) as a dependency. Tests use recorded fixtures with synthetic construction data. A separate, manual `smoke` run hits the sandbox before demos.

## Consequences
Whole suite runs in about a second, which makes the Stop-hook gate cheap. Fixtures must be refreshed when pinning a new QBO minor version.
