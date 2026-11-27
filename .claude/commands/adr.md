---
description: Record an architecture decision in MADR format
argument-hint: "<decision title>"
---
1. Find the highest number in `docs/adr/` and use the next one, zero-padded to 4 digits.
2. Copy `docs/adr/0000-template.md` to `docs/adr/<number>-<kebab-title>.md`.
3. Fill it for: $ARGUMENTS. At least two considered options, each with honest pros and cons.
   Keep it under 60 lines. Status `accepted` unless the human said otherwise.
4. If it replaces an older ADR, set the old one's status to `superseded by ADR-<number>`.
5. Add a one-line entry to `docs/adr/README.md`.
