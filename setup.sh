#!/usr/bin/env bash
# Gets this game ready to start: fetches the engine, and writes the .env file that Docker reads, with
# fresh keys in it.
#
#   ./setup.sh you@example.com
#
# The address is the first staff member's. Run it again after changing settings.json: the keys and
# whatever you added to .env yourself stay as they are.
set -euo pipefail
umask 077

fail() {
  printf 'setup: %s\n' "$*" >&2
  exit 1
}

# shellcheck source=engine.sh
source "$(dirname "${BASH_SOURCE[0]}")/engine.sh"
command -v openssl >/dev/null || fail "install openssl first: it makes the keys"
if [[ -f "$keys" ]] && ! grep -qx "GAME=$game" "$keys"; then
  fail "$keys belongs to another game. Every game needs an engine of its own."
fi
get_engine
get_setting_props
compose=(docker-compose.yml docker-compose.blank.yml)
# Without a sign-in server: only whoever runs the world logs in.
only_host=""
if grep -qE '^ *"signIn": *"host",? *$' "$here/settings.json"; then
  only_host=true
  compose+=(docker-compose.light.yml)
  [[ -f "$engine/docker-compose.light.yml" ]] || fail '"signIn": "host" needs engine 0.1.8 or newer (engine.sh)'
fi
# Containers and settings of the game's own, laid over the engine's.
[[ ! -f "$here/compose.yml" ]] || compose+=("games/$game/compose.yml")
# Up to version 0.1.1 of the engine these names began with WA_. What they say stays.
if [[ -f "$keys" ]] && grep -q '^WA_' "$keys"; then
  sed -E 's/^WA_(DOMAIN|SECRET_KEY|OIDC_|ADMIN_)/PLAY_\1/' "$keys" >"$keys.new"
  mv "$keys.new" "$keys"
fi

# What .env says now, or the second word.
now() {
  local line=""
  [[ ! -f "$keys" ]] || line="$(grep -m1 "^$1=" "$keys" || true)"
  if [[ -n "${line#*=}" ]]; then printf '%s' "${line#*=}"; else printf '%s' "${2:-}"; fi
}
uuid() {
  local hex
  hex="$(openssl rand -hex 16)"
  printf '%s-%s-4%s-8%s-%s' "${hex:0:8}" "${hex:8:4}" "${hex:13:3}" "${hex:17:3}" "${hex:20:12}"
}

address="$(setting address)"
town="$(setting firstTown)"
[[ "$address" =~ ^([a-z0-9-]+\.)+[a-z]+$ ]] || fail 'settings.json needs an "address", such as "mytown.localhost"'
[[ "$town" =~ ^[a-z0-9-]+$ ]] || fail 'settings.json needs a "firstTown", such as "starter-town"'
name="$(setting name)"
[[ -n "$name" && "$name" != *[\\\$\`]* ]] || fail 'settings.json needs a "name", without \ $ or `'
powered_by=""
! grep -qE '^ *"poweredBy": *true,? *$' "$here/settings.json" || powered_by=true
staff="${1:-$(now PLATFORM_ADMIN_EMAILS)}"
[[ "$staff" =~ ^[^[:space:]@,=\'\"\$#]+@[^[:space:]@,=\'\"\$#]+\.[a-zA-Z]+$ ]] ||
  fail "say who the first staff member is: ./setup.sh you@example.com"
protocol=https
[[ "$address" != *.localhost ]] || protocol=http
if [[ "$protocol" == https && -z "$only_host" ]] && grep -q 'WRITE HERE' "$here"/notices/*.md; then
  fail "fill in the WRITE HERE lines in notices/ before other people can reach the game"
fi

written=" "
put() {
  printf '%s=%s\n' "$1" "$2"
  written+="$1 "
}

trap 'rm -f "$keys.new"' EXIT
{
  printf '# Written by the setup.sh of %s. It holds the keys to the game: never share or commit it.\n' "$game"
  put GAME "$game"
  put COMPOSE_PROJECT_NAME "$game"
  put COMPOSE_FILE "$(IFS=:; printf %s "${compose[*]}")"
  put BRAND_NAME "\"$name\""
  put SHOW_POWERED_BY "$powered_by"
  # The folder of the setting's props, beside the game's.
  put SETTING_PROPS "$([[ -z "$(setting settingProps)" ]] || setting setting)"
  put PROTOCOL "$protocol"
  put PLAY_DOMAIN "play.$address"
  put APP_DOMAIN "app.$address"
  put MAPS_DOMAIN "maps.$address"
  put AUTH_DOMAIN "auth.$address"
  put START_ROOM_URL "/~/built/$town/$town.wam"
  put PLATFORM_ADMIN_EMAILS "$staff"
  put AUTHENTIK_BOOTSTRAP_EMAIL "$staff"
  # The name infra/authentik/blueprints/play-oidc.yaml has for the game.
  put PLAY_OIDC_CLIENT_ID manytowns-hub
  put FEEDBACK_MEDIA_DIR /data/feedback-media

  # Yours to change in .env itself. The game answers only on this computer until HTTP_PORT says more.
  put HTTP_PORT "$(now HTTP_PORT 127.0.0.1:80)"
  put AUTHENTIK_EMAIL__HOST "$(now AUTHENTIK_EMAIL__HOST localhost)"
  put AUTHENTIK_EMAIL__PORT "$(now AUTHENTIK_EMAIL__PORT 25)"
  put AUTHENTIK_EMAIL__USERNAME "$(now AUTHENTIK_EMAIL__USERNAME)"
  put AUTHENTIK_EMAIL__PASSWORD "$(now AUTHENTIK_EMAIL__PASSWORD)"
  put AUTHENTIK_EMAIL__USE_TLS "$(now AUTHENTIK_EMAIL__USE_TLS false)"
  put AUTHENTIK_EMAIL__FROM "$(now AUTHENTIK_EMAIL__FROM)"
  put SIGN_UP_MAILS_A_DAY "$(now SIGN_UP_MAILS_A_DAY)"
  for key in DISCORD_CLIENT_ID DISCORD_CLIENT_SECRET GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET; do
    put "$key" "$(now "$key")"
  done
  [[ -z "$only_host" ]] || put HOST_PASSWORD "$(now HOST_PASSWORD "$(openssl rand -hex 12)")"
  # What does HTTPS in front of the game is on this computer, unless .env says otherwise.
  [[ "$protocol" == http ]] ||
    put TRUSTED_PROXIES "$(now TRUSTED_PROXIES 127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16)"

  # A key of its own for everything the Compose files insist on, and for these, which they don't.
  needed="$(cd "$engine" && grep -ohE '\$\{[A-Z0-9_]+:\?' "${compose[@]}" | tr -d '${:?' | sort -u)"
  for key in $needed ADMIN_API_TOKEN AUTHENTIK_BOOTSTRAP_PASSWORD AUTHENTIK_BOOTSTRAP_TOKEN \
    FEEDBACK_MEDIA_SECRET PLAY_OIDC_CLIENT_SECRET; do
    [[ "$written" != *" $key "* ]] || continue
    if [[ "$key" == *_EPOCH ]]; then fresh="$(uuid)"; else fresh="$(openssl rand -hex 32)"; fi
    put "$key" "$(now "$key" "$fresh")"
  done

  # Whatever else you added.
  if [[ -f "$keys" ]]; then
    while IFS= read -r line || [[ -n "$line" ]]; do
      [[ "$line" == [A-Z]*=* && "$written" != *" ${line%%=*} "* ]] || continue
      printf '%s\n' "$line"
    done <"$keys"
  fi
} >"$keys.new"
mv "$keys.new" "$keys"

printf 'Wrote the keys of %s, at %s://play.%s\n' "$game" "$protocol" "$address"
if [[ -n "$only_host" ]]; then
  printf 'Now run start.sh. Then log in with HOST_PASSWORD from .env.\n'
else
  printf 'Now run start.sh. Then log in with your email address and AUTHENTIK_BOOTSTRAP_PASSWORD from .env.\n'
fi
