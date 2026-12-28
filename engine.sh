# Which engine this game runs on. To move to a newer one, change the version and run setup.sh and
# start.sh. An address you log in to with a key works too, such as git@github.com:you/engine.git.
ENGINE_FROM=https://github.com/manytowns/manytowns.git
ENGINE_VERSION=v0.1.7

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

# Gets the engine at its version, and puts the game in it. Programs in Docker read these files, so
# they can't be for their owner alone.
get_engine() (
  umask 022
  [[ "$engine" == "$here/engine" ]] || return 0
  if [[ "$(git -C "$engine" describe --tags --exact-match 2>/dev/null)" != "$ENGINE_VERSION" ]]; then
    printf 'Getting the engine, %s.\n' "$ENGINE_VERSION"
    [[ -d "$engine/.git" ]] || git init -q "$engine"
    git -C "$engine" fetch -q --depth 1 "$ENGINE_FROM" "refs/tags/$ENGINE_VERSION:refs/tags/$ENGINE_VERSION" ||
      fail "could not get $ENGINE_VERSION from $ENGINE_FROM (engine.sh)"
    git -C "$engine" checkout -q --detach "$ENGINE_VERSION"
  fi
  ln -sfn ../.env "$engine/.env"
  # A copy, because Docker sees only what is in the engine's folder. The folders themselves stay: a
  # running game goes on reading its notices from there.
  mkdir -p "$engine/games/$game"
  find "$engine/games/$game" -name node_modules -prune -o ! -type d -exec rm -f {} +
  tar -C "$here" --exclude=./engine --exclude=./.git --exclude=./.env --exclude=node_modules -cf - . |
    tar -C "$engine/games/$game" -xf -
)
