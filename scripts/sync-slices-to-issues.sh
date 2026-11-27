#!/usr/bin/env bash
# Pushes each docs/slices/S-*.md that has no "issue:" line yet to GitHub Issues,
# then writes the issue URL back into the slice file. Needs the gh CLI, logged in.
# Usage: scripts/sync-slices-to-issues.sh [owner/repo]
set -euo pipefail
repo="${1:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"

for f in docs/slices/S-*.md; do
  grep -q '^issue:' "$f" && continue
  title="$(grep -m1 '^# ' "$f" | sed 's/^# //')"
  url="$(gh issue create --repo "$repo" --title "$title" --body-file "$f" --label slice)"
  sed -i.bak "0,/^status:/s||issue: $url\nstatus:|" "$f" && rm -f "$f.bak"
  echo "created $url for $f"
done
