# ADR-0003: Shared Connector contract, QuickBooks first

- Status: accepted
- Date: 2026-11-26

## Context
QuickBooks Online is integration #1; payroll, banking and job costing follow. Each must plug in without platform changes, and writes back to accounting systems change a client's books.

## Considered options
1. Bespoke integration code per source: fast for one, multiplies effort for each new one.
2. Adopt Airbyte/Singer protocol wholesale: mature, but heavy runtime for a solo founder.
3. Thin in-house `Connector` interface (pull with cursor, health), inspired by Singer's cursor model.

## Decision
Thin `Connector` interface in `@atc/core`. Pulls are idempotent and cursor-based; records land in `staged_records`. Write-backs never call the source directly: they go to `writeback_requests` and need an owner's approval.

## Consequences
New connectors are one package each and testable with fixtures. Wrapping an Airbyte connector behind the interface stays possible later.
