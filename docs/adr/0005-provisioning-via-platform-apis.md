# ADR-0005: Provision with platform APIs behind ports

- Status: accepted
- Date: 2026-11-26

## Context
Onboarding a client must become one command and be repeatable. Requirement: avoid lock-in and stay movable across clouds.

## Considered options
1. Click-ops checklist: today's state.
2. OpenTofu/Terraform with GitHub, Supabase and Vercel providers: declarative, portable, but adds state storage and a new tool for a non-technical founder.
3. Small TypeScript provisioner: pure `buildPlan` + idempotent `ensure*` adapters per platform behind ports.

## Decision
TypeScript provisioner for MVP1 (same language as the app, unit-testable with fakes, dry-run by default). Each platform is a port, so replacing Vercel with another host is one adapter. OpenTofu is the post-MVP1 path once the platform set is stable.

## Consequences
Re-running a failed provision is safe. The registry (`infra/instances.json`) drives migration fan-out. We own a little more code than with OpenTofu.
