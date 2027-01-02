#!/usr/bin/env bash
# Starts this game, or brings it up to date after a change. The first time takes about ten minutes.
#
#   ./start.sh [--no-backup]
#
# When the engine has changed it makes a backup first, in ~/town-backups. --no-backup skips that.
# Run setup.sh first. To stop: docker compose stop, in the engine's folder.
set -euo pipefail

fail() {
  printf 'start: %s\n' "$*" >&2
  exit 1
}

# shellcheck source=engine.sh
source "$(dirname "${BASH_SOURCE[0]}")/engine.sh"
[[ $# == 0 || "$*" == --no-backup ]] || fail "it knows only --no-backup"
grep -qsx "GAME=$game" "$keys" || fail "run setup.sh first"
get_engine
get_setting_props
cd "$engine"
[[ -f assets/map-sheets/sheets.json ]] ||
  fail "the engine's map pictures are missing: run 'git checkout -- assets/map-sheets' in $engine"
value() { grep -m1 "^$1=" "$keys" | cut -d= -f2-; }
# Only whoever runs the world logs in, so there is no sign-in server.
only_host=""
[[ "$(value COMPOSE_FILE)" != *docker-compose.light.yml* ]] || only_host=true
if [[ -z "$only_host" && "$(value PROTOCOL)" == https && ("$(value AUTHENTIK_EMAIL__HOST)" == localhost || -z "$(value AUTHENTIK_EMAIL__FROM)") ]]; then
  fail "fill in the AUTHENTIK_EMAIL__ lines in $keys first: nobody can sign up without email"
fi
for service in Discord Google; do
  [[ "$(value PROTOCOL)" != https || -z "$(value "${service^^}_CLIENT_SECRET")" ]] ||
    grep -q "$service" "games/$game/notices/privacy.md" ||
    fail "say in notices/privacy.md that people can log in with $service first: README.md has the words"
done

[[ -d assets/universal-lpc-generator ]] || scripts/get-character-parts.sh
install -d -m 755 runtime-data/flags runtime-data/world
# Ready-made characters. This game has none.
collection=runtime-data/world/lpc-collection.json
[[ -f "$collection" ]] || printf '{ "collectionName": "", "textures": [] }\n' >"$collection"
chmod 644 "$collection"

# Before anything of the new version runs. Engines up to 0.1.16 can't do it: they have no backup.sh.
# --before-update looks only at the version's number, which two commits can share. So whenever this isn't
# the commit that the saved game last started on, it gets a backup whatever the number says.
started=runtime-data/started-engine
commit="$([[ ! -e .git ]] || git rev-parse HEAD)"
how=--before-update
if [[ -n "$commit" && "$(cat "$started" 2>/dev/null)" != "$commit" ]] &&
  docker volume inspect "$(value COMPOSE_PROJECT_NAME)_platform-db-data" >/dev/null 2>&1; then
  how=""
fi
if [[ $# == 0 && -f scripts/backup.sh ]]; then
  scripts/backup.sh ${how:+"$how"} ||
    fail "no backup could be made (above), so nothing is updated. To go on without one: ./start.sh --no-backup"
fi
docker compose build
docker compose up --detach --wait platform-db
database="postgres://platform:$(value PLATFORM_DB_PASSWORD)@platform-db:5432/platform"
docker compose run --rm --no-deps \
  --env DATABASE_URL="$database" \
  --env PLATFORM_API_DB_PASSWORD="$(value PLATFORM_API_DB_PASSWORD)" \
  --env WORLD_NAME="$(value BRAND_NAME | tr -d '"')" \
  --entrypoint pnpm api --filter @manytowns/db db:start:engine
# The game's own tables, when package.json has a "database" script (engine/docs/a-game.md).
docker compose run --rm --no-deps --env DATABASE_URL="$database" \
  --entrypoint pnpm api --filter "./games/$game" run --if-present database
docker compose up --detach --remove-orphans --wait
# The sign-in server reads its settings again only when their files change, not when .env does. On
# the first start its own ones have to be in before ours are.
settings() {
  local said try
  for try in {1..20}; do
    said="$(docker compose exec -T authentik-worker ak apply_blueprint "$@" 2>&1)" && return
    sleep 5
  done
  fail "the sign-in server refused its settings: $(tail -n 4 <<<"$said")"
}
[[ -n "$only_host" ]] || settings email-accounts/player-management-token.yaml custom/play-oidc.yaml custom/app-forward-auth.yaml
# Sign-in settings of the game's own, which its compose.yml puts in /blueprints/game.
for file in "games/$game"/blueprints/*.yaml; do
  [[ -n "$only_host" || ! -f "$file" ]] || settings "game/$(basename "$file")"
done
[[ -n "$only_host" ]] || settings email-accounts/email-accounts.yaml &
docker compose exec -T api pnpm --filter "./games/$game" first-start
wait $!
# Discord and Google, which need the settings above. Engines up to 0.1.7 don't have them.
[[ -n "$only_host" || ! -f infra/authentik/email-accounts/other-services.yaml ]] || settings email-accounts/other-services.yaml

[[ -z "$commit" ]] || printf '%s\n' "$commit" >"$started"
printf 'Ready: %s://%s\n' "$(value PROTOCOL)" "$(value PLAY_DOMAIN)"
