# Which engine this game runs on: a version, such as v0.4.3, or the whole name of one commit, 40
# letters and numbers. To move to a newer one, change it and run setup.sh and start.sh. An address you
# log in to with a key works too, such as git@github.com:you/engine.git.
ENGINE_FROM=https://github.com/manytowns/manytowns.git
ENGINE_VERSION=0a1a5be8f567d0cfe1f1e0b2fef926752cb59f51

# The rest is for setup.sh and start.sh, which read this file. They find the game in $here, its keys
# in $keys and the engine in $engine, where Docker has to run.
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
game="$(basename "$here")"
[[ "$game" =~ ^[a-z][a-z0-9-]*$ ]] || fail "name the folder in small letters, such as mytown"

if [[ "$here" == */games/"$game" && -f "$here/../../docker-compose.blank.yml" ]]; then
  # The game is inside the engine already.
  engine="$(cd "$here/../.." && pwd -P)"
  keys="$engine/.env"
else
  engine="$here/engine"
  keys="$here/.env"
fi

# A line of settings.json that is in quotes.
setting() { sed -nE "s/^ *\"$1\": *\"([^\"]*)\",? *\$/\1/p" "$here/settings.json"; }

# Gets the engine at its version, and puts the game in it. Programs in Docker read these files, so
# they can't be for their owner alone.
get_engine() (
  umask 022
  [[ "$engine" == "$here/engine" ]] || return 0
  # A version can be moved to another commit. The whole name of a commit is always the same engine.
  local is_commit="" has="" wanted="refs/tags/$ENGINE_VERSION:refs/tags/$ENGINE_VERSION"
  if [[ "$ENGINE_VERSION" =~ ^[0-9a-f]{40}$ ]]; then
    is_commit=true
    wanted="$ENGINE_VERSION"
  fi
  if [[ -d "$engine/.git" ]]; then
    if [[ -n "$is_commit" ]]; then
      has="$(git -C "$engine" rev-parse HEAD 2>/dev/null || true)"
    else
      has="$(git -C "$engine" describe --tags --exact-match 2>/dev/null || true)"
    fi
  fi
  if [[ "$has" != "$ENGINE_VERSION" ]]; then
    printf 'Getting the engine, %s.\n' "$ENGINE_VERSION"
    [[ -d "$engine/.git" ]] || git init -q "$engine"
    git -C "$engine" fetch -q --depth 1 "$ENGINE_FROM" "$wanted" ||
      fail "could not get $ENGINE_VERSION from $ENGINE_FROM (engine.sh)"
    git -C "$engine" checkout -q --detach "$ENGINE_VERSION" ||
      fail "could not put $ENGINE_VERSION in $engine: was something changed in there?"
  fi
  # Up to engine 0.4 the starter town was the engine's. A game copied from Anytown before then asks for it
  # there, and would stop only after its saved game had changed.
  if [[ ! -e "$engine/packages/api/src/map-templates/starter-town.ts" ]] &&
    grep -rqsE '@manytowns/api/src/map-templates/starter-(town|street)' "$here/src"; then
    fail "this engine has no starter town. Copy src/maps/, src/towns.ts, src/game.ts and src/settings.ts from Anytown first. See README.md under \"From an earlier Anytown\"."
  fi
  ln -sfn ../.env "$engine/.env"
  # A copy, because Docker sees only what is in the engine's folder. The folders themselves stay: a
  # running game goes on reading its notices from there.
  mkdir -p "$engine/games/$game"
  find "$engine/games/$game" -name node_modules -prune -o ! -type d -exec rm -f {} +
  # setup.sh can leave .env.new behind if interrupted. Neither key file belongs in the avatar mount.
  tar -C "$here" --exclude=./engine --exclude=./.git --exclude=./.env --exclude=./.env.new \
    --exclude=node_modules -cf - . |
    tar -C "$engine/games/$game" -xf -
)

# Gets the props of the setting, when settings.json says where they are. Only the lists and the
# finished pictures come along: nothing in there is ever run.
get_setting_props() (
  umask 022
  from="$(setting settingProps)"
  [[ -n "$from" ]] || return 0
  name="$(setting setting)"
  [[ "$name" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] || fail '"settingProps" needs a "setting" too, in settings.json'
  [[ "$name" != "$game" ]] || fail "this folder has the name of its setting: give it another"
  [[ "$from" == *#?* ]] || fail '"settingProps" needs a version at its end, such as #v1'
  grep -q SETTING_PROPS "$engine/docker-compose.blank.yml" ||
    fail '"settingProps" needs engine 0.1.8 or newer (engine.sh)'
  folder="$engine/games/$name"
  [[ "$(cat "$folder/fetched-from" 2>/dev/null)" != "$from" ]] || return 0
  [[ ! -e "$folder" || -f "$folder/fetched-from" ]] || fail "$folder is there already, and setup.sh didn't put it there"
  printf 'Getting the props of %s, %s.\n' "$name" "${from##*#}"
  got="$(mktemp -d)"
  trap 'rm -rf "$got"' EXIT
  git init -q "$got/git"
  git -C "$got/git" fetch -q --depth 1 -- "${from%#*}" "refs/tags/${from##*#}" ||
    fail "could not get ${from##*#} from ${from%#*} (settingProps in settings.json)"
  if git -C "$got/git" ls-tree -r FETCH_HEAD props map-sheets | grep -qv '^100'; then
    fail "the props of $name have links in them, which could lead anywhere"
  fi
  mkdir "$got/new"
  git -C "$got/git" archive FETCH_HEAD props map-sheets | tar -C "$got/new" -xf - ||
    fail "${from%#*} has no props and map-sheets folders in it"
  printf '%s\n' "$from" >"$got/new/fetched-from"
  chmod 755 "$got/new"
  rm -rf "$folder"
  mv "$got/new" "$folder"
)
