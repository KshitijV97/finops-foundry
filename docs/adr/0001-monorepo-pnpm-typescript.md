# ADR-0001: Monorepo with pnpm workspaces and TypeScript

- Status: accepted
- Date: 2026-11-26

## Context
Units must be plug-and-play and independently testable, and an AI agent must be able to work on one unit without loading the whole codebase. The founder's stack is already TypeScript on Vercel.

## Considered options
1. Monorepo, pnpm workspaces, one package per unit: one install, shared tooling, per-package context for agents. Needs discipline on boundaries.
2. Polyrepo, one repo per unit: hard isolation, but N CI setups, version juggling, and agents lose cross-unit context.
3. Single package with folders: simplest, but nothing stops units reaching into each other.

## Decision
Monorepo with pnpm workspaces. Packages import each other only through `src/index.ts`. Biome (one fast FOSS tool) for lint+format, Vitest for tests, `tsc -b` project references for typecheck.

## Consequences
Adding a connector is adding a package. Boundary violations are visible in review. Turborepo can be added later if CI gets slow.
