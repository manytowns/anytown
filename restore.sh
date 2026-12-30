#!/usr/bin/env bash
# Puts this game back as it was in a backup, and starts it. What is in it now goes, after a copy of it is
# made beside the backup.
#
#   ./restore.sh ~/town-backups/mytown-2027-01-02-030000.tar
#
# On another computer, run setup.sh first. To go back to an older engine, run this before you change the
# version in engine.sh: it says what to do next.
set -euo pipefail

fail() {
  printf 'restore: %s\n' "$*" >&2
  exit 1
}

# shellcheck source=engine.sh
source "$(dirname "${BASH_SOURCE[0]}")/engine.sh"
[[ -f "$engine/scripts/restore.sh" ]] ||
  fail "this needs engine 0.2.0 or newer. Write a newer version in engine.sh, run setup.sh, and then this again."
exec "$engine/scripts/restore.sh" --then "$here/start.sh" "$@"
