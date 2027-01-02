import type { Game } from "@manytowns/api/src/game/game.ts";
import { readGameProps } from "@manytowns/wa-maps/src/read-game-props.ts";
import { builtMapPath } from "@manytowns/wa-maps/src/plan/built-paths.ts";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { maps } from "./maps/templates.ts";
import { loadSettings } from "./settings.ts";

const settings = loadSettings();
const { name, tagline, setting, settingProps, runBy, settingHome, coordinator, firstTown } =
  settings;

/** The props of the setting, and under `props` in this folder any of the game's own. */
const props =
  setting && settingProps
    ? readGameProps(basename(fileURLToPath(new URL("..", import.meta.url))), setting)
    : undefined;

/**
 * This game's answers to what the engine asks. Each one it leaves out has a default that is good
 * for plain roleplay: packages/api/src/game/game.ts lists them all.
 */
export const game: Game = {
  name: "blank",
  site: { name, tagline, setting, worldLists: { runBy, settingHome, directory: coordinator } },
  ...(props ? { props } : {}),
  open: () => ({
    places: { town: builtMapPath(firstTown) },
    maps,
    ...(settings.tryWithoutAccount ? { visitors: {} } : {}),
  }),
};
