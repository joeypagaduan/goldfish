#!/usr/bin/env bash
# Starts the next copy of everyone's decks, from the workflow in .github/workflows/decks.yml.
#   next-copy.sh         at the end of a copy: only the newest run carries on, so there's never more than one chain
#   next-copy.sh check   after publishing: starts a copy if none is running or waiting
set -euo pipefail
if [ "${1:-}" = check ]; then
  for s in queued in_progress waiting pending requested; do
    [ "$(gh run list -w decks.yml -s "$s" -L 1 --json databaseId -q length)" = 0 ] || { echo 'Already going.'; exit 0; }
  done
else
  newest=$(gh run list -w decks.yml -L 1 --json databaseId -q '.[0].databaseId')
  [ "$newest" = "$GITHUB_RUN_ID" ] || { echo 'A newer run carries on.'; exit 0; }
  # without its wait timer this would start runs nonstop
  began=$(gh run view "$GITHUB_RUN_ID" --json createdAt -q '.createdAt|fromdate')
  [ $(($(date +%s) - began)) -ge 600 ] || { echo '::error::The decks-wait environment has no wait timer. See README.md.'; exit 1; }
fi
for k in 1 2 3 4; do gh workflow run decks.yml --ref main && { echo 'Started.'; exit 0; }; sleep $((k * ${PAUSE:-15})); done
echo '::error::The next copy could not be started.'; exit 1
