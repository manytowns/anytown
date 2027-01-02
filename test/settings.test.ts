import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadSettings, readSettings } from "../src/settings.ts";

const settings = loadSettings();
const notice = (name: string) =>
  readFileSync(new URL(`../notices/${name}.md`, import.meta.url), "utf8");

describe("the game's settings", () => {
  it("says everything that is wrong at once", () => {
    const wrong = {
      ...settings,
      address: "https://Mytown.example",
      firstTown: "atlantis",
      rules: 1,
    };
    expect(() => readSettings(wrong)).toThrow(/"address".*"firstTown".*"rules" is not a setting/u);
    expect(() => readSettings([])).toThrow("settings.json");
    expect(() => readSettings({})).toThrow(/"name".*"minimumAge"/u);
  });

  it("can name a setting, written the one way others write it", () => {
    expect(settings.setting).toBeUndefined();
    expect(readSettings({ ...settings, setting: "old-mill" }).setting).toBe("old-mill");
    for (const setting of ["", "Old Mill", "old--mill", "a".repeat(41), 7]) {
      expect(() => readSettings({ ...settings, setting })).toThrow("setting");
    }
  });

  it("can say who runs it, and who keeps the list of its setting", () => {
    const more = { runBy: "Ada", settingHome: "https://play.mill.example" };
    expect(readSettings({ ...settings, ...more })).toMatchObject(more);
    for (const settingHome of ["play.mill.example", "http://mill.example", "https://a.example/b"]) {
      expect(() => readSettings({ ...settings, settingHome })).toThrow("settingHome");
    }
    expect(() => readSettings({ ...settings, runBy: "" })).toThrow("runBy");
  });

  it("can name a coordinator of towns other than manytowns.com", () => {
    expect(settings.coordinator).toBeUndefined();
    for (const coordinator of ["https://towns.example", "http://towns.localhost:3100"]) {
      expect(readSettings({ ...settings, coordinator }).coordinator).toBe(coordinator);
    }
    for (const coordinator of [
      "",
      "towns.example",
      "http://towns.example",
      "https://a.example/b",
    ]) {
      expect(() => readSettings({ ...settings, coordinator })).toThrow("coordinator");
    }
  });

  it("can let people try it without an account, when 18 is old enough", () => {
    expect(settings.tryWithoutAccount).toBe(false);
    const open = { ...settings, tryWithoutAccount: true };
    expect(readSettings(open).tryWithoutAccount).toBe(true);
    expect(() => readSettings({ ...open, minimumAge: 21 })).toThrow("tryWithoutAccount");
    expect(() => readSettings({ ...open, tryWithoutAccount: "yes" })).toThrow("tryWithoutAccount");
  });

  it("lets nobody under 18 in, and takes no way in but email and the host's own", () => {
    expect(readSettings({ ...settings, signIn: "host" }).signIn).toBe("host");
    expect(() => readSettings({ ...settings, minimumAge: 13 })).toThrow("minimumAge");
    expect(() => readSettings({ ...settings, signIn: "anybody" })).toThrow("signIn");
  });
});

describe("the game's notices", () => {
  it("are plain enough to be shown as pages: headings, paragraphs, lists and links", () => {
    for (const page of [notice("privacy"), notice("conduct")]) {
      expect(page).toMatch(/^# \S/u);
      expect(page).not.toMatch(/[<>|`]|^\s*\d+\.|!\[|\*\*/mu);
    }
  });

  it("give the age the settings give", () => {
    for (const page of [notice("privacy"), notice("conduct")]) {
      expect(page).toContain(`${settings.minimumAge} or older`);
    }
  });
});
