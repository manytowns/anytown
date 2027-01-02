#!/usr/bin/env bash
# Puts everything this game has saved in one file: accounts, characters, maps, pictures and keys. People
# can go on playing.
#
#   ./backup.sh [--keep-days 7] [folder]
#
# The folder is ~/town-backups unless you name another. --keep-days throws older ones away. What is in
# this folder, such as settings.json, isn't in the backup: keep that with git.
set -euo pipefail

fail() {
  printf 'backup: %s\n' "$*" >&2
  exit 1
}

# shellcheck source=engine.sh
source "$(dirname "${BASH_SOURCE[0]}")/engine.sh"
[[ -f "$engine/scripts/backup.sh" ]] ||
  fail "this needs engine 0.2.0 or newer. To update: change the version in engine.sh, run setup.sh, then this, then start.sh."
exec "$engine/scripts/backup.sh" "$@"
