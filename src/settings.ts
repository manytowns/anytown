import { readFileSync } from "node:fs";
import { TOWNS } from "./towns.ts";

/** What settings.json holds. README.md says what each one does. */
export interface Settings {
  name: string;
  tagline: string;
  /** Which setting it is played in, the same in every world of it. Missing: a world by itself. */
  setting?: string;
  /** A small "Powered by Manytowns" under the logo, where people log in. */
  poweredBy: boolean;
  /** The site's address. Its parts go in front: play., app., maps. and auth. */
  address: string;
  firstTown: string;
  /** With an email address and a password: the only way in the engine brings itself. */
  signIn: "email";
  minimumAge: number;
}

type Check = readonly [ok: (value: unknown) => boolean, says: string];

const words =
  (longest: number) =>
  (value: unknown): boolean =>
    typeof value === "string" && value.trim() === value && value !== "" && value.length <= longest;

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
      (typeof value === "string" && value.length <= 40 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(value)),
    'left out, or 1 to 40 small letters, digits and single dashes, such as "old-mill"',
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
  signIn: [(value) => value === "email", '"email"'],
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
  if (wrong.length > 0) throw new Error(`settings.json: ${wrong.join(" ")}`);
  return values as unknown as Settings;
}

/** This game's own settings. */
export function loadSettings(): Settings {
  const file = new URL("../settings.json", import.meta.url);
  return readSettings(JSON.parse(readFileSync(file, "utf8")));
}
