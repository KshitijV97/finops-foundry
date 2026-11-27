---
description: Grill the human about a feature, then write it up as one or more ready slices
argument-hint: "<feature idea in a sentence>"
---
Feature idea: $ARGUMENTS

1. Read `docs/prd/mvp1-demo.md` and the list of files in `docs/slices/` (names only).
2. Grill: ask the human one question at a time, at most 6, each with your recommended answer.
   Stop early once scope, acceptance criteria and out-of-scope are clear.
3. Split the work into slices that each fit one session: one package, under ~300 changed lines,
   independently testable.
4. Write each as `docs/slices/S-<next number>-<kebab-name>.md` using `docs/slices/_template.md`,
   with `status: ready`. Keep `context:` to the fewest files that let a fresh agent do it.
5. Print the new slice ids. Do not implement anything.
