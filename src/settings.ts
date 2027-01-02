import { readFileSync } from "node:fs";
import { TOWNS } from "./towns.ts";

/** What settings.json holds. README.md says what each one does. */
export interface Settings {
  name: string;
  tagline: string;
  /** Which setting it is played in, the same in every world of it. Missing: a world by itself. */
  setting?: string;
  /** Where the setting's props are: the address of a git repository, "#" and a version. */
  settingProps?: string;
  /** Who runs it, as players of other worlds read it. */
  runBy?: string;
  /** Who keeps the list of the setting's worlds, when the directory at manytowns.com doesn't know. */
  settingHome?: string;
  /** Who keeps the list of towns and settings instead of manytowns.com. It runs no town and has no say here. */
  coordinator?: string;
  /** A small "Powered by Manytowns" under the logo, where people log in. */
  poweredBy: boolean;
  /** The site's address. Its parts go in front: play., app., maps. and auth. */
  address: string;
  firstTown: string;
  /**
   * "email": people sign up with an email address and a password. "host": only whoever runs the world
   * logs in, and everybody else comes from another world.
   */
  signIn: "email" | "host";
  /** Anybody can try it without an account. Their character is deleted a day after they were last here. */
  tryWithoutAccount?: boolean;
  minimumAge: number;
}

type Check = readonly [ok: (value: unknown) => boolean, says: string];

const words =
  (longest: number) =>
  (value: unknown): boolean =>
    typeof value === "string" && value.trim() === value && value !== "" && value.length <= longest;

/** An address on the internet, or one on this computer for trying it out. */
const isOrigin = (value: unknown): boolean =>
  typeof value === "string" &&
  /^(?:https:\/\/[a-z0-9.-]+|http:\/\/[a-z0-9.-]+\.localhost)(?::\d+)?$/u.test(value);

const CHECKS: Readonly<Record<keyof Settings, Check>> = {
  // setup.sh copies it to .env, where these mean something else.
  name: [
    (value) => words(40)(value) && !/["\\$`]/u.test(String(value)),
    'a name of 1 to 40 letters, without " \\ $ or `',
  ],
  tagline: [words(80), "a line of 1 to 80 letters"],
  setting: [
    (value) =>
      value === undefined ||
      (typeof value === "string" &&
        value.length <= 40 &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(value)),
    'left out, or 1 to 40 small letters, digits and single dashes, such as "old-mill"',
  ],
  settingProps: [
    (value) =>
      value === undefined ||
      (typeof value === "string" && /^[^\s"\\#-][^\s"\\#]*#[A-Za-z0-9][\w.-]*$/u.test(value)),
    'left out, or an address and a version, such as "https://example.com/old-mill.git#v1"',
  ],
  runBy: [(value) => value === undefined || words(80)(value), "left out, or 1 to 80 letters"],
  settingHome: [
    (value) => value === undefined || isOrigin(value),
    'left out, or the address of a world, such as "https://play.mill.example"',
  ],
  coordinator: [
    (value) => value === undefined || isOrigin(value),
    'left out, or the address of a coordinator, such as "https://towns.example"',
  ],
  poweredBy: [(value) => typeof value === "boolean", "true or false"],
  address: [
    (value) =>
      typeof value === "string" &&
      value.length <= 200 &&
      /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]+$/u.test(value),
    'an address in small letters without https://, such as "mytown.example"',
  ],
  firstTown: [
    (value) => typeof value === "string" && Object.hasOwn(TOWNS, value),
    `one of: ${Object.keys(TOWNS).join(", ")}`,
  ],
  signIn: [(value) => value === "email" || value === "host", '"email" or "host"'],
  tryWithoutAccount: [
    (value) => value === undefined || typeof value === "boolean",
    "left out, or true or false",
  ],
  minimumAge: [
    (value) => Number.isInteger(value) && Number(value) >= 18 && Number(value) <= 99,
    "a whole number, 18 or more",
  ],
};

/** Reads settings, or says everything that is wrong with them at once. */
export function readSettings(given: unknown): Settings {
  if (typeof given !== "object" || given === null || Array.isArray(given)) {
    throw new Error("settings.json must be a list of names and values in { }.");
  }
  const values = given as Record<string, unknown>;
  const wrong = [
    ...Object.entries(CHECKS).flatMap(([key, [ok, says]]) =>
      ok(values[key]) ? [] : [`"${key}" must be ${says}.`],
    ),
    ...Object.keys(values).flatMap((key) =>
      Object.hasOwn(CHECKS, key) ? [] : [`"${key}" is not a setting.`],
    ),
  ];
  if (values.settingProps !== undefined && values.setting === undefined) {
    wrong.push('"settingProps" needs a "setting" too.');
  }
  // The engine asks whoever comes in this way to say they are 18, whatever this game's own age is.
  if (values.tryWithoutAccount === true && Number(values.minimumAge) > 18) {
    wrong.push('"tryWithoutAccount" needs a "minimumAge" of 18.');
  }
  if (wrong.length > 0) throw new Error(`settings.json: ${wrong.join(" ")}`);
  return values as unknown as Settings;
}

/** This game's own settings. */
export function loadSettings(): Settings {
  const file = new URL("../settings.json", import.meta.url);
  return readSettings(JSON.parse(readFileSync(file, "utf8")));
}
