---
description: Show the slice build order and what is waiting on a human
---
Run `pnpm -s slices` and print its output as is. Then list, for each slice with `status: needs-input`,
the bullet points under its "Needs from a human" or "Questions" section. Change nothing.
