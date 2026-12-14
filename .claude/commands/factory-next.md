---
description: Take the next ready slice and run it through the mechanical build loop
argument-hint: "[slice id, e.g. S-04] (optional)"
---
Run exactly these steps. Do not skip, reorder, or explore beyond what each step names.

0. **Start clean.** `git status --porcelain` must be empty and you must be on `main` (else stop and
   report). Run `git pull --ff-only`.
1. **Pick.** If `$ARGUMENTS` names a slice, use `docs/slices/$ARGUMENTS*.md`. Otherwise run `pnpm -s slices`
   and take the first slice in its build order. If none, say "queue empty" and stop.
   Then `git checkout -b factory/<slice id>` (e.g. `factory/S-12`).
2. **Load context.** Read the slice file, then only the files under its `context:` list, plus
   `docs/recipes.md` when the slice lists it. A context file that does not exist yet is created by an
   earlier slice: if it is missing, stop (see step 10).
3. **Plan in 5 lines max.** State which files you will create or change. No essays.
4. **Red.** Turn each acceptance criterion into a failing test. Run `pnpm test -- <path>` and confirm it
   fails for the right reason.
5. **Green.** Write the minimum code to pass. Use fixtures, never live APIs. Follow the slice's
   Implementation notes literally: names, signatures and file paths.
6. **Gate.** Run `pnpm format`, then `pnpm verify:quiet` until it prints `VERIFY OK`. Never delete, skip or
   weaken a test or a check to get green.
7. **Record.**
   - If you chose between real alternatives that the slice did not decide, run the `/adr` steps for it.
   - Update the technical/functional docs the slice lists under `docs:`.
   - Set the slice `status: done`, tick its criteria, and fill `## Outcome` with 2-3 lines (include any
     new environment variables a human must add to `.env.example`).
8. **Commit.** `git add -A && git commit -m "<type>(<scope>): <summary> [<slice id>]"`.
9. **Push and report.** `git push -u origin factory/<slice id>`, then report in 3 lines: what shipped,
   test count delta, anything the human must do.
10. **If stuck** (a criterion is ambiguous, a context file is missing, the notes contradict the code, or
    the gates are still red after 3 honest attempts): do not improvise. Add a `## Questions` section to the
    slice with the exact question(s), set `status: needs-input`, commit with
    `docs(slices): questions for <slice id>`, push the branch, and report the questions.
