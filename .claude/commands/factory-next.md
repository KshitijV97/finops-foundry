---
description: Take the next ready slice and run it through the mechanical build loop
argument-hint: "[slice id, e.g. S-04] (optional)"
---
Run exactly these steps. Do not skip, reorder, or explore beyond what each step names.

1. **Pick.** If `$ARGUMENTS` names a slice, use `docs/slices/$ARGUMENTS*.md`. Otherwise pick the
   lowest-numbered file in `docs/slices/` with `status: ready` whose `depends:` slices are all `done`.
   If none, say "queue empty" and stop.
2. **Load context.** Read the slice file, then only the files under its `context:` list.
3. **Plan in 5 lines max.** State which files you will create or change. No essays.
4. **Red.** Turn each acceptance criterion into a failing test. Run `pnpm test -- <path>` and confirm it fails for the right reason.
5. **Green.** Write the minimum code to pass. Use fixtures, never live APIs.
6. **Gate.** Run `pnpm verify:quiet` until it prints `VERIFY OK`.
7. **Record.**
   - If you chose between real alternatives, run the `/adr` steps for it.
   - Update technical/functional docs the slice lists under `docs:`.
   - Set the slice `status: done` and fill its `## Outcome` with 2-3 lines.
8. **Commit.** `git add -A && git commit -m "<type>(<scope>): <summary> [<slice id>]"`.
9. **Report** in 3 lines: what shipped, test count delta, anything the human must do.
