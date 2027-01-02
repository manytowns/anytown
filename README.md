# Anytown

A small game made with Manytowns: one town, somebody to talk to, no setting and no rules. Copy it to start
a game of your own.

You need Docker (Compose 2.24.4 or newer), Bash 4 or newer, git, Python 3, `openssl` and about 10 GB of disk.
The engine's backup scripts also use GNU tools including `sha256sum` and `realpath`.

## Make your own

1. On GitHub, press **Use this template** and give the new repository your game's name, in small letters,
   such as `mytown`. Then clone it to the computer the game will run on. Without GitHub, copy this folder
   and name it the same way.
2. Fill in `settings.json` (below).
3. Read the two pages in `notices/` and make them yours. Fill in the lines in `privacy.md` that say
   WRITE HERE.
4. Fetch the engine and make the keys. The email address is yours: it makes you the first member of staff.

   ```bash
   ./setup.sh you@example.com
   ```

   The engine goes in `engine/`. The keys go in `.env`: never share that file, and keep a copy of it.
   The avatar service can read the game folder inside the engine. Setup leaves `.env` and `.env.new` out
   of that copy. Keep private source art, key copies and backups outside the game folder, even if Git ignores them.

5. Start it:

   ```bash
   ./start.sh
   ```

   The first time takes ten minutes or more. It fetches the art for characters, builds the town and puts
   somebody in it to talk to. It ends with the game's address, such as http://play.mytown.localhost.

6. Log in with your email address. Your password is `AUTHENTIK_BOOTSTRAP_PASSWORD` in `.env`, or
   `HOST_PASSWORD` if only you log in. Make a character and press Play. Staff's own pages are under Manage.

Run `start.sh` again after any change. To stop the game: `docker compose stop` in `engine/`.

Your game stays on the engine in `engine.sh` until you change it. `ENGINE_VERSION` there is a version, such as `v0.4.3`,
or the whole name of one commit, which can never come to mean another engine.

**It is set to a commit that isn't released yet.** This Anytown has its starter town in its own folder, and needs an
engine that takes it from there. No released engine does: when one does, its version belongs in `engine.sh`. Until then
this is for trying out, not for a game with people in it. [All versions](https://github.com/manytowns/manytowns/releases)
says which are stable now.

To update: read "To update" in the engine's changelog, change `ENGINE_VERSION`, then run `setup.sh` and `start.sh`,
which makes a backup first (below). Leave `engine/` itself alone: your game is copied into it each time. Coming from a
game that was copied from Anytown earlier, read "From an earlier Anytown" first.

## Backups

```bash
./backup.sh                                              # makes one file in ~/town-backups
./restore.sh ~/town-backups/mytown-2027-01-02-040000.tar # puts the game back as it was then
```

A backup has the accounts, characters, maps, pictures and keys. Keep it as safe as `.env`, and keep a copy on another
computer. People can play while it is made. `start.sh` makes one by itself whenever the engine isn't the very commit
it last started on, and stops if it can't. It keeps that commit in `engine/runtime-data/started-engine`, so the first
start with these scripts makes one too.
`./start.sh --no-backup` goes on without one. `restore.sh` asks first, and keeps a copy of the game as it is now.

**This folder isn't in the backup**: not `settings.json`, `notices/`, `theme/`, `src/`, `compose.yml`, `props/` or any
other file of your own. Only `.env` is. Keep the rest in git or copy it yourself.

`engine/docs/running.md` has the rest, under "Looking after it": one every night, another computer, and going back to
an older version.

## From an earlier Anytown

A game you copied from Anytown earlier doesn't get changes by itself. It also takes its starter town from the engine,
which no longer has one.

1. Save or commit your game's own folder. The backup leaves it out.
2. Copy `engine.sh`, `start.sh`, `backup.sh`, `restore.sh`, `src/maps/`, `src/towns.ts`, `src/game.ts`
   and `src/settings.ts`. Keep your own `settings.json`, notices, theme and other custom files.
   If you changed the source files, merge the following changes into your copies.
   - In `src/towns.ts`, import the starter town from `"./maps/starter-town.ts"`.
   - In `src/game.ts`, add `import { maps } from "./maps/templates.ts";` and include `maps` in what `open` returns.
   - The new `src/game.ts` reads `coordinator` even if you leave it out of `settings.json`. In `src/settings.ts`,
     add `coordinator?: string;` to `Settings` and copy the `isOrigin` helper and the `coordinator` entry in `CHECKS`.
     If you kept your own `src/game.ts`, read `coordinator` from `settings` and add `directory: coordinator` to
     `worldLists`. You can skip both coordinator changes together if you keep both files and omit the setting.
3. Run `./setup.sh`. It gets the new engine and keeps your keys. The game goes on running on the old one.
4. Run `./start.sh`. Look for "Saved" before the build and database migrations begin.
5. Look whether you can log in, and whether your maps, characters and NPCs are there.
6. Open each map on the Maps page and press "Build it again". Older maps work without it, but miss some of what is new.

What to know before you begin:

- **Writing the old version back doesn't undo it.** The database changes by itself (0010 to 0013), and an older engine
  isn't made for that. Going back takes the backup from step 4, and loses what happened since.
- **Don't change only the version.** With the old `start.sh` nothing makes a backup.
- **Names of props.** If your game or its setting has props of its own, none may have a name the engine has too. 0.2.0
  took 173 new ones and 0.2.1 another 29: the changelog lists them. The start stops and says which name it is.
- **Your town stays as it was built**, at the same address. Only a new game gets the redrawn starter town and a greeter.
- **NPCs can't be taken over or retired** where people sign in with an email address, neither old ones nor new ones.
  They stand, talk and go off duty as they should. The engine doesn't mark their accounts as its own yet.
- **Weapons in hand** have new pictures, which `start.sh` doesn't fetch for a game that has its character art already.
  Run `engine/scripts/get-character-parts.sh` before step 4 to add them.
- **Migrations of your own** and a changed copy of the engine's sign-in settings need more: see 0.2.0 and 0.4.0 in
  `engine/CHANGELOG.md`.

## settings.json

| Setting             | What it is                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| `name`              | What the game is called.                                                                          |
| `tagline`           | The line under the name.                                                                          |
| `setting`           | May be left out. The setting it is played in, such as `old-mill` (below).                         |
| `settingProps`      | May be left out. Where your setting's own props are (below).                                      |
| `runBy`             | May be left out. Who runs it, as players of other worlds read it.                                 |
| `settingHome`       | May be left out. The world that keeps the list of your setting, if manytowns.com doesn't have it. |
| `coordinator`       | May be left out. Who keeps the list of towns, instead of manytowns.com (below).                   |
| `poweredBy`         | `true`: a small "Powered by Manytowns" under your logo. `false`: nothing.                         |
| `address`           | Where it lives. Anything ending in `.localhost` works on your own computer only.                  |
| `firstTown`         | The town people arrive in: `starter-town`, or one you add in `src/towns.ts`.                      |
| `signIn`            | `email`: people sign up with an email address. `host`: only you log in (below).                   |
| `tryWithoutAccount` | May be left out. `true`: anybody can try it without an account (below).                           |
| `minimumAge`        | How old players must be, 18 or more. If you change it, change it in `notices/` too.               |

`setting` is for a world that shares its setting with others, such as a farm that players run beside a bigger
game. Write it exactly as the others do. Without it, yours is a world by itself. Anybody can read it, with the
game's name, address and engine version, at `/world.json` on the `play.` address.

Some settings have props of their own, such as their signs and lamps. The people who run the setting give you the
address and the version, and you put both in `settingProps`: `"https://example.com/old-mill.git#v1"`. The props are
then in the map maker, beside Manytowns' own. For a newer version, change what is after the `#`. When you add
props to a world that is already running, publish them on the staff page "Props" too, so that they can be put down in
its rooms.

Your world is private until you make it public, on the staff page "Other worlds". Until then only people who know
its address can come.

After a change, run `setup.sh` and then `start.sh`. Your keys stay. `firstTown` is the exception: it is
built once, so choose it before you start.

### The town and the coordinator

This folder is a whole town: its own server, accounts, maps and database. It needs nothing of anybody else's to run.

A **coordinator** is a separate program that keeps a list of towns, so that players can find them. It has no town in it,
can't start, stop or change yours, and never gets your keys or accounts. Without one you lose only that list. There
are three ways:

- **Leave `coordinator` out.** A public town is then listed at manytowns.com.
- **Use somebody else's.** Put its address in `coordinator`, such as `"https://towns.example"`.
- **Run your own.** It comes with the engine: `engine/docs/coordinator.md`. Give it a folder and an address of its own,
  apart from the town's, and put that address in `coordinator`.

Your town is in no list until you make it public on "Other worlds". Being in one lets nobody in: you still say there who
may come. If your setting has a list of its own, `settingHome` goes before the coordinator.

### A place of your own beside a bigger game

With `"signIn": "host"` only you log in, and your friends walk in with their characters from the bigger game. There
is no sign-up and no email, it needs less than half the memory, and you can skip `privacy.md`. Set `setting` to the
bigger game's, start your world, and say on "Other worlds" who may come in. You can make an invite link there.
`engine/docs/running.md` has the rest, under "A lighter world".

### Without an account

With `"tryWithoutAccount": true`, people can choose "Try it without an account" where they log in, or start at `/try`
on the `play.` address. They get a name and a figure in one press, and share the town with everybody. A day after they
were last here, their character is deleted. Staff see them on the Players page, marked "visitor", and can ban them.

Put this in `notices/privacy.md`:

> - If you try it without an account: your character, until about a day after you were last here.
>   Your internet address stays in memory for a day, to count how many people come in from one place.

`engine/docs/a-game.md` has the rest, under "Without an account": something to pick first, a town for each visitor
alone, and how many may come in.

### A real address

A real address also needs `play.`, `app.`, `maps.` and `auth.` in front of it to lead to your computer, and
something there that does HTTPS. With `"signIn": "host"` there is no `auth.`.

Before you let anybody sign up:

1. Sign-up sends email. Fill in the `AUTHENTIK_EMAIL__` lines in `.env` with your mail provider's details.
   `engine/docs/running.md` has them for Resend, under Email, and how to send yourself one.
2. In Authentik, at the `auth.` address, open System > Settings and set event retention to `days=30`. The
   privacy page promises that.
3. If you like, let people log in with Discord or Google too. `engine/docs/running.md` says how, under "Log in
   with Discord or Google". Put this in `notices/privacy.md`, with only the services you use:

   > - If you log in with Discord or Google: your account number there and your email address. We never see your
   >   password there, and we don't keep your name or picture. Discord or Google learns that you log in here, and
   >   when.

## The look

It looks like Manytowns, with its own logo in `theme/logo.webp`, which every page where people log in
shows. Put yours in its place, about 1100 by 500 pixels. Add a `theme/icon.png` of your own, 64 by 64, for
the browser tab. Colors, fonts and other pictures go in `theme/` too; `engine/packages/theme/README.md`
lists them all.

## The town

Robin stands by the fire. Change what they say on the NPCs page, or change `GREETER` in `src/towns.ts`
before the first start. Staff draw more maps on the Maps page.

The starter town has a campfire, a notice board, an inn, a Post Office, a shop and three houses, two of
them for players to claim. Its roads run to the edges, where you can join another map.

All of it is in this folder, not in the engine:

| File                         | What it is                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| `src/maps/starter-town.ts`   | The town, with the rooms inside its buildings.                                        |
| `src/maps/starter-street.ts` | A street with three houses, to begin a new map with.                                  |
| `src/maps/templates.ts`      | What staff can begin a new map with on the Maps page. "Empty ground" is always there. |
| `src/towns.ts`               | Which towns a new game can open with, and the greeter.                                |
| `src/maps/legacy/`           | Older rooms the engine once made. Anytown uses none of them: `rooms.ts` says more.    |

Changing these files doesn't change a town that is built already. Staff do that on the Maps page. Keep the name
`starter-town` in a game that runs: it is part of the town's address.

## The rules

`src/game.ts` holds your game's answers to what the engine asks. It starts almost empty, which is a town
for plain roleplay. `engine/packages/api/src/game/game.ts` lists every question.

Your game can also have these, and the scripts find them:

| In your game's folder | What it is                                                                              |
| --------------------- | --------------------------------------------------------------------------------------- |
| `compose.yml`         | Containers, settings and addresses of its own: `engine/docs/running.md`.                |
| `blueprints/`         | Sign-in settings of its own. `compose.yml` has to put the folder in Authentik.          |
| `migrations/`         | Tables of its own, with a `database` script in `package.json`: `engine/docs/a-game.md`. |
| `props/`              | Things of its own to put on maps: `engine/docs/art.md`.                                 |

To check your code you also need Node 24 and pnpm. After `setup.sh`, in `engine/`: `pnpm install`, then
`pnpm --filter ./games/mytown test`.

## License

Copy and change what is here for any game, under the [MIT license](LICENSE). Three things are not part of that:

- **The logo.** `theme/logo.webp` belongs to Manytowns and is under no license. Put your own in its place
  before you open your game.
- **The starter town, the street and the older rooms.** `src/maps/starter-town.ts`, `src/maps/starter-street.ts` and the
  sandbox, hub and outpost in `src/maps/legacy/` came from the engine and keep its terms, which each file names at its
  top.
- **The engine.** It is fetched into `engine/` and has terms of its own, in `engine/LICENSE`. The art comes
  with it: `engine/ART-CREDITS.md` names the artists, whose credit your game has to keep.
