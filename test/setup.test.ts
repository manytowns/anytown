import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSettings } from "../src/settings.ts";

// These run the real git, openssl and bash, which take long on a busy computer.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const game = fileURLToPath(new URL("..", import.meta.url));
const repository = join(game, "../..");
const compose = ["docker-compose.yml", "docker-compose.blank.yml"];
const light = "docker-compose.light.yml";
const { address: ours, firstTown, name } = loadSettings();
const address = "mytown.localhost";
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "game-setup-"));
  for (const file of compose) copyFileSync(join(repository, file), join(root, file));
  mkdirSync(join(root, "games/mytown"), { recursive: true });
  for (const part of [
    "setup.sh",
    "start.sh",
    "backup.sh",
    "restore.sh",
    "engine.sh",
    "settings.json",
    "notices",
  ]) {
    cpSync(join(game, part), join(root, "games/mytown", part), {
      recursive: true,
    });
  }
  change("settings.json", `"${ours}"`, `"${address}"`);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const setup = (...staff: string[]) =>
  execFileSync("bash", [join(root, "games/mytown/setup.sh"), ...staff], {
    encoding: "utf8",
    stdio: "pipe",
  });
const env = () =>
  new Map(
    readFileSync(join(root, ".env"), "utf8")
      .split("\n")
      .filter((line) => /^[A-Z]/u.test(line))
      .map(
        (line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)] as const,
      ),
  );
const change = (file: string, from: string, to: string) => {
  const path = join(root, "games/mytown", file);
  const before = readFileSync(path, "utf8");
  expect(before).toContain(from);
  writeFileSync(path, before.replace(from, to));
};

describe("setup.sh", () => {
  it("fills in everything Docker asks for, with no key used twice", () => {
    const said = setup("staff@example.com");
    const made = env();
    const asked = compose
      .flatMap((file) => [
        ...readFileSync(join(root, file), "utf8").matchAll(/\$\{(\w+)(\}|:\?)/gu),
      ])
      .map((found) => found[1]!);
    expect(asked.length).toBeGreaterThan(20);
    for (const name of asked) expect(made.get(name), name).toBeTruthy();

    const keys = [...made].filter(([, value]) => /^[0-9a-f-]{32,}$/u.test(value));
    expect(keys.length).toBeGreaterThan(20);
    expect(new Set(keys.map(([, value]) => value)).size).toBe(keys.length);
    for (const [name, value] of made) {
      if (!name.endsWith("_EPOCH")) continue;
      expect(value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/u);
    }
    expect(statSync(join(root, ".env")).mode & 0o077).toBe(0);
    for (const [, value] of keys) expect(said).not.toContain(value);
  });

  it("takes the address, the town and the folder's name", () => {
    setup("staff@example.com");
    expect(Object.fromEntries(env())).toMatchObject({
      GAME: "mytown",
      BRAND_NAME: `"${name}"`,
      COMPOSE_PROJECT_NAME: "mytown",
      PLAY_DOMAIN: `play.${address}`,
      START_ROOM_URL: `/~/built/${firstTown}/${firstTown}.wam`,
      PLATFORM_ADMIN_EMAILS: "staff@example.com",
    });
  });

  it("shows Powered by Manytowns only when settings.json says so", () => {
    setup("staff@example.com");
    expect(env().get("SHOW_POWERED_BY")).toBe("true");
    change("settings.json", '"poweredBy": true', '"poweredBy": false');
    setup();
    // Not "false": the sign-in would take that for a yes.
    expect(env().get("SHOW_POWERED_BY")).toBe("");
  });

  it("keeps the keys, and what you added, when it runs again", () => {
    setup("staff@example.com");
    const before = env();
    appendFileSync(join(root, ".env"), "STUN_SERVER=stun:stun.example:3478\n");
    change("settings.json", `"${address}"`, '"othertown.localhost"');
    setup();
    expect(env()).toEqual(
      new Map([
        ...before,
        ["STUN_SERVER", "stun:stun.example:3478"],
        ["PLAY_DOMAIN", "play.othertown.localhost"],
        ["APP_DOMAIN", "app.othertown.localhost"],
        ["MAPS_DOMAIN", "maps.othertown.localhost"],
        ["AUTH_DOMAIN", "auth.othertown.localhost"],
      ]),
    );
  });

  it("keeps the keys of a game from before version 0.1.2", () => {
    setup("staff@example.com");
    const before = env();
    const path = join(root, ".env");
    writeFileSync(path, readFileSync(path, "utf8").replace(/^PLAY_/gmu, "WA_"));
    setup();
    expect(env()).toEqual(before);
    expect(statSync(path).mode & 0o077).toBe(0);
  });

  it("lays the game's own compose.yml over the engine's, and makes the keys it asks for", () => {
    const own = join(root, "games/mytown/compose.yml");
    writeFileSync(own, "# ${MYTOWN_KEY:?run setup.sh} ${MYTOWN_OPTION:-}\n");
    setup("staff@example.com");
    expect(env().get("COMPOSE_FILE")).toBe([...compose, "games/mytown/compose.yml"].join(":"));
    expect(env().get("MYTOWN_KEY")).toMatch(/^[0-9a-f]{64}$/u);
    expect(env().has("MYTOWN_OPTION")).toBe(false);
    rmSync(own);
    setup();
    expect(env().get("COMPOSE_FILE")).toBe(compose.join(":"));
  });

  it("leaves another game's keys alone", () => {
    writeFileSync(join(root, ".env"), "ADMIN_API_TOKEN=somebody-elses\n");
    expect(() => setup("staff@example.com")).toThrow(/belongs to another game/u);
    expect(readFileSync(join(root, ".env"), "utf8")).toBe("ADMIN_API_TOKEN=somebody-elses\n");
  });

  it("fetches the engine when the game stands on its own, and puts the game in it", () => {
    const git = (...words: string[]) =>
      execFileSync("git", [
        "-C",
        root,
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@example.com",
        ...words,
      ]);
    const alone = join(root, "my/games/mytown");
    cpSync(join(root, "games/mytown"), alone, { recursive: true });
    git("init", "-q");
    git("add", ...compose);
    git("commit", "-qm", "engine");
    const script = join(alone, "engine.sh");
    git("tag", "v1");
    writeFileSync(
      script,
      readFileSync(script, "utf8")
        .replace(/^ENGINE_FROM=.*$/mu, `ENGINE_FROM=file://${root}`)
        .replace(/^ENGINE_VERSION=.*$/mu, "ENGINE_VERSION=v1"),
    );
    const run = () =>
      execFileSync("bash", [join(alone, "setup.sh"), "staff@example.com"], {
        stdio: "pipe",
      });
    run();
    const keys = readFileSync(join(alone, ".env"), "utf8");
    expect(readFileSync(join(alone, "engine/.env"), "utf8")).toBe(keys);
    const inside = join(alone, "engine/games/mytown");
    expect(readFileSync(join(inside, "settings.json"), "utf8")).toContain(address);
    expect(existsSync(join(inside, ".env"))).toBe(false);
    expect(existsSync(join(inside, "engine"))).toBe(false);
    const folder = statSync(join(inside, "notices")).ino;
    // Again, with what changed in the game and the same keys.
    rmSync(join(alone, "notices/privacy.md"));
    // A temporary key file from an interrupted setup must stay out of the avatar service's mount.
    writeFileSync(join(alone, ".env.new"), "incomplete");
    run();
    expect(existsSync(join(inside, ".env"))).toBe(false);
    expect(existsSync(join(inside, ".env.new"))).toBe(false);
    expect(existsSync(join(inside, "notices/privacy.md"))).toBe(false);
    // A running game has this very folder open.
    expect(statSync(join(inside, "notices")).ino).toBe(folder);
    expect(readFileSync(join(alone, ".env"), "utf8")).toBe(keys);
  });

  describe("with the props of a setting", () => {
    let mill: string;
    const git = (...words: string[]) =>
      execFileSync("git", [
        "-C",
        mill,
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@example.com",
        ...words,
      ]);
    const version = (tag: string, says: string) => {
      writeFileSync(join(mill, "props/catalog.json"), says);
      git("add", ".");
      git("commit", "-qm", tag);
      git("tag", tag);
    };
    const settle = (from: string) =>
      change(
        "settings.json",
        '"poweredBy"',
        `"setting": "old-mill",\n  "settingProps": "${from}",\n  "poweredBy"`,
      );
    const fetched = (file: string) => join(root, "games/old-mill", file);
    beforeEach(() => {
      mill = join(root, "elsewhere");
      for (const folder of ["props", "map-sheets", "src"]) {
        mkdirSync(join(mill, folder), { recursive: true });
      }
      writeFileSync(join(mill, "map-sheets/sheets.json"), "{}");
      writeFileSync(join(mill, "src/server.ts"), "");
      writeFileSync(join(mill, "package.json"), "{}");
      git("init", "-q");
      version("v1", "one");
      version("v2", "two");
    });

    it("fetches the version it names, and only lists and pictures", () => {
      settle(`file://${mill}#v1`);
      expect(setup("staff@example.com")).toContain("Getting the props of old-mill, v1");
      expect(env().get("SETTING_PROPS")).toBe("old-mill");
      expect(readFileSync(fetched("props/catalog.json"), "utf8")).toBe("one");
      expect(existsSync(fetched("map-sheets/sheets.json"))).toBe(true);
      expect(existsSync(fetched("package.json"))).toBe(false);
      expect(existsSync(fetched("src"))).toBe(false);
      expect(statSync(fetched(".")).mode & 0o777).toBe(0o755);
      expect(setup()).not.toContain("Getting the props");

      change("settings.json", "#v1", "#v2");
      setup();
      expect(readFileSync(fetched("props/catalog.json"), "utf8")).toBe("two");
      change("settings.json", "#v2", "#v3");
      expect(() => setup()).toThrow(/could not get v3/u);
      expect(readFileSync(fetched("props/catalog.json"), "utf8")).toBe("two");
    });

    it("leaves alone a folder it didn't make, and takes no links", () => {
      settle(`file://${mill}#v1`);
      mkdirSync(fetched("props"), { recursive: true });
      expect(() => setup("staff@example.com")).toThrow(/there already/u);
      rmSync(fetched("."), { recursive: true });
      symlinkSync("/etc/hosts", join(mill, "props/taxonomy.json"));
      version("v4", "four");
      change("settings.json", "#v1", "#v4");
      expect(() => setup("staff@example.com")).toThrow(/links in them/u);
    });

    it("needs none when settings.json names none", () => {
      setup("staff@example.com");
      expect(env().get("SETTING_PROPS")).toBe("");
    });
  });

  it("asks who the first staff member is", () => {
    expect(() => setup()).toThrow(/first staff member/u);
    expect(() => setup("not an address")).toThrow(/first staff member/u);
  });

  it("takes a real address only once the notices say who runs the site", () => {
    change("settings.json", `"${address}"`, '"mytown.example"');
    appendFileSync(join(root, "games/mytown/notices/privacy.md"), "WRITE HERE\n");
    expect(() => setup("staff@example.com")).toThrow(/WRITE HERE/u);
    const page = join(root, "games/mytown/notices/privacy.md");
    writeFileSync(page, readFileSync(page, "utf8").replaceAll("WRITE HERE", ""));
    setup("staff@example.com");
    expect(env().get("PROTOCOL")).toBe("https");
    // Or links in emails say http, and everybody has one address.
    expect(env().get("TRUSTED_PROXIES")).toContain("172.16.0.0/12");
    // Nobody could confirm an account, so it doesn't start.
    mkdirSync(join(root, "assets/map-sheets"), { recursive: true });
    writeFileSync(join(root, "assets/map-sheets/sheets.json"), "{}");
    const start = () =>
      execFileSync("bash", [join(root, "games/mytown/start.sh")], {
        stdio: "pipe",
      });
    expect(start).toThrow(/AUTHENTIK_EMAIL__/u);
    // The notice has to name a service before people can log in with it.
    const fillIn = (...lines: string[]) => {
      const names = lines.map((line) => line.slice(0, line.indexOf("=") + 1));
      const others = readFileSync(join(root, ".env"), "utf8")
        .split("\n")
        .filter((line) => !names.some((name) => line.startsWith(name)));
      writeFileSync(join(root, ".env"), [...others, ...lines, ""].join("\n"));
    };
    fillIn(
      "AUTHENTIK_EMAIL__HOST=smtp.example.com",
      "AUTHENTIK_EMAIL__FROM=town@example.com",
      "DISCORD_CLIENT_ID=1",
      "DISCORD_CLIENT_SECRET=secret",
    );
    expect(start).toThrow(/log in with Discord/u);
    setup("staff@example.com");
    expect(env().get("DISCORD_CLIENT_SECRET")).toBe("secret");
  });

  it("leaves the sign-in server out where only the host logs in", () => {
    copyFileSync(join(repository, light), join(root, light));
    change("settings.json", `"${address}"`, '"mytown.example"');
    change("settings.json", '"signIn": "email"', '"signIn": "host"');
    // Nobody signs up, so there is no privacy page to fill in.
    appendFileSync(join(root, "games/mytown/notices/privacy.md"), "WRITE HERE\n");
    expect(setup("ada@example.com")).toContain("HOST_PASSWORD");
    const made = env();
    expect(made.get("COMPOSE_FILE")).toBe([...compose, light].join(":"));
    expect(made.get("HOST_PASSWORD")).toMatch(/^[0-9a-f]{24}$/u);
    setup();
    expect(env().get("HOST_PASSWORD")).toBe(made.get("HOST_PASSWORD"));

    // Letting people sign up later brings it back.
    change("settings.json", '"signIn": "host"', '"signIn": "email"');
    writeFileSync(join(root, "games/mytown/notices/privacy.md"), "# Privacy\n");
    setup();
    expect(env().get("COMPOSE_FILE")).toBe(compose.join(":"));
  });

  it("backs up and restores with the engine's own scripts", () => {
    const run = (script: string, ...words: string[]) =>
      execFileSync("bash", [join(root, "games/mytown", script), ...words], {
        encoding: "utf8",
        stdio: "pipe",
      });
    for (const script of ["backup.sh", "restore.sh"]) {
      expect(() => run(script)).toThrow(/needs engine 0\.2\.0/u);
      mkdirSync(join(root, "scripts"), { recursive: true });
      writeFileSync(join(root, "scripts", script), '#!/bin/sh\necho "$@"\n', { mode: 0o755 });
    }
    expect(run("backup.sh", "--keep-days", "7")).toBe("--keep-days 7\n");
    expect(run("restore.sh", "one.tar")).toBe(`--then ${root}/games/mytown/start.sh one.tar\n`);
  });

  it("gets exactly the commit it names, and says when there is none", () => {
    const git = (...words: string[]) =>
      execFileSync("git", ["-C", root, "-c", "user.name=a", "-c", "user.email=a@b.c", ...words], {
        encoding: "utf8",
        stdio: "pipe",
      }).trim();
    const alone = join(root, "alone/mytown");
    git("init", "-q");
    git("config", "uploadpack.allowAnySHA1InWant", "true");
    git("add", ...compose);
    git("commit", "-qm", "one");
    const first = git("rev-parse", "HEAD");
    git("commit", "-q", "--allow-empty", "-m", "two");
    const second = git("rev-parse", "HEAD");
    cpSync(join(root, "games/mytown"), alone, { recursive: true });
    const script = join(alone, "engine.sh");
    const pin = (commit: string) =>
      writeFileSync(
        script,
        readFileSync(script, "utf8")
          .replace(/^ENGINE_FROM=.*$/mu, `ENGINE_FROM=file://${root}`)
          .replace(/^ENGINE_VERSION=.*$/mu, `ENGINE_VERSION=${commit}`),
      );
    const run = () =>
      execFileSync("bash", [join(alone, "setup.sh"), "staff@example.com"], {
        encoding: "utf8",
        stdio: "pipe",
      });
    const has = () =>
      execFileSync("git", ["-C", join(alone, "engine"), "rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim();
    for (const commit of [first, second]) {
      pin(commit);
      expect(run()).toContain("Getting the engine");
      expect(has()).toBe(commit);
      expect(run()).not.toContain("Getting the engine");
    }
    const keys = readFileSync(join(alone, ".env"), "utf8");
    pin("0".repeat(40));
    expect(run).toThrow(/could not get 0{40}/u);
    expect(has()).toBe(second);
    expect(readFileSync(join(alone, ".env"), "utf8")).toBe(keys);
  });

  it("stops before an engine without the town that an older copy still takes from it", () => {
    const git = (...words: string[]) =>
      execFileSync("git", ["-C", root, "-c", "user.name=a", "-c", "user.email=a@b.c", ...words]);
    const alone = join(root, "alone/mytown");
    cpSync(join(root, "games/mytown"), alone, { recursive: true });
    git("init", "-q");
    git("add", ...compose);
    git("commit", "-qm", "engine");
    const script = join(alone, "engine.sh");
    writeFileSync(
      script,
      readFileSync(script, "utf8")
        .replace(/^ENGINE_FROM=.*$/mu, `ENGINE_FROM=file://${root}`)
        .replace(/^ENGINE_VERSION=.*$/mu, "ENGINE_VERSION=v1"),
    );
    git("tag", "v1");
    const run = () =>
      execFileSync("bash", [join(alone, "setup.sh"), "staff@example.com"], { stdio: "pipe" });
    mkdirSync(join(alone, "src"), { recursive: true });
    const towns = join(alone, "src/towns.ts");
    writeFileSync(towns, 'import "@manytowns/api/src/map-templates/starter-town.ts";\n');
    expect(run).toThrow(/no starter town\. Copy src\/maps\/.*src\/settings\.ts/u);
    expect(existsSync(join(alone, "engine/games/mytown"))).toBe(false);
    copyFileSync(join(game, "src/towns.ts"), towns);
    cpSync(join(game, "src/maps"), join(alone, "src/maps"), { recursive: true });
    expect(run).not.toThrow();
  });

  describe("start.sh, before an update", () => {
    /** Runs it with a `docker` and an engine's backup.sh that only write down what they were asked. */
    const start = (...words: string[]) => {
      const log = join(root, "asked.log");
      writeFileSync(log, "");
      let failed = "";
      try {
        execFileSync("bash", [join(root, "games/mytown/start.sh"), ...words], {
          encoding: "utf8",
          stdio: "pipe",
          env: { ...process.env, PATH: `${join(root, "bin")}:${process.env.PATH}`, ASKED: log },
        });
      } catch (error) {
        failed = String((error as { stderr: string }).stderr);
      }
      return { failed, asked: readFileSync(log, "utf8").trimEnd().split("\n") };
    };
    const program = (path: string, says: string) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), `#!/bin/sh\n${says}\n`, { mode: 0o755 });
    };
    beforeEach(() => {
      setup("staff@example.com");
      mkdirSync(join(root, "assets/map-sheets"), { recursive: true });
      writeFileSync(join(root, "assets/map-sheets/sheets.json"), "{}");
      mkdirSync(join(root, "assets/universal-lpc-generator"));
      program("bin/docker", 'echo "docker $*" >>"$ASKED"');
      program("scripts/backup.sh", 'echo "backup $*" >>"$ASKED"');
    });

    it("makes a backup before anything of the new version is built or run", () => {
      const { failed, asked } = start();
      expect(failed).toBe("");
      expect(asked[0]).toBe("backup --before-update");
      expect(asked[1]).toBe("docker compose build");
      expect(asked.filter((line) => line.startsWith("backup"))).toHaveLength(1);
    });

    it("backs up between two engines that have the same number, and not when it is the same one", () => {
      const git = (...words: string[]) =>
        execFileSync("git", ["-C", root, "-c", "user.name=a", "-c", "user.email=a@b.c", ...words], {
          encoding: "utf8",
          stdio: "pipe",
        }).trim();
      git("init", "-q");
      git("commit", "-q", "--allow-empty", "-m", "one");
      // The stand-in for docker says that there is something saved.
      const backups = () => start().asked.filter((line) => line.startsWith("backup"));
      expect(backups()).toEqual(["backup "]);
      expect(readFileSync(join(root, "runtime-data/started-engine"), "utf8").trim()).toBe(
        git("rev-parse", "HEAD"),
      );
      expect(backups()).toEqual(["backup --before-update"]);
      git("commit", "-q", "--allow-empty", "-m", "two");
      expect(backups()).toEqual(["backup "]);
    });

    it("has nothing to back up the first time", () => {
      execFileSync("git", ["init", "-q", root]);
      execFileSync(
        "git",
        ["-C", root, "-c", "user.name=a", "-c", "user.email=a@b.c"].concat([
          "commit",
          "-q",
          "--allow-empty",
          "-m",
          "one",
        ]),
      );
      program("bin/docker", 'echo "docker $*" >>"$ASKED"; [ "$1" != volume ]');
      const { failed, asked } = start();
      expect(failed).toBe("");
      expect(asked.filter((line) => line.startsWith("backup"))).toEqual(["backup --before-update"]);
    });

    it("doesn't take a start that failed for one that worked", () => {
      execFileSync("git", ["init", "-q", root]);
      program("bin/docker", 'echo "docker $*" >>"$ASKED"; [ "$2" != build ]');
      start();
      expect(existsSync(join(root, "runtime-data/started-engine"))).toBe(false);
    });

    it("updates nothing when the backup fails", () => {
      program("scripts/backup.sh", 'echo "backup $*" >>"$ASKED"; exit 1');
      const { failed, asked } = start();
      expect(failed).toContain("nothing is updated");
      expect(asked).toEqual(["backup --before-update"]);
    });

    it("goes on without one when told to", () => {
      const { failed, asked } = start("--no-backup");
      expect(failed).toBe("");
      expect(asked[0]).toBe("docker compose build");
      expect(asked.join("\n")).not.toContain("backup");
    });

    it("goes on without one on an engine that has no backup.sh", () => {
      rmSync(join(root, "scripts/backup.sh"));
      const { failed, asked } = start();
      expect(failed).toBe("");
      expect(asked[0]).toBe("docker compose build");
    });

    it("does nothing when it doesn't know a word", () => {
      for (const words of [["--nobackup"], ["--no-backup", "now"]]) {
        const { failed, asked } = start(...words);
        expect(failed).toContain("it knows only --no-backup");
        expect(asked).toEqual([""]);
      }
    });
  });

  it("says when the engine is too old for that", () => {
    change("settings.json", '"signIn": "email"', '"signIn": "host"');
    expect(() => setup("ada@example.com")).toThrow(/0\.1\.8/u);
  });
});
