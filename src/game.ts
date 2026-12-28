import type { Game } from "@manytowns/api/src/game/game.ts";
import { builtMapPath } from "@manytowns/wa-maps/src/plan/built-paths.ts";
import { loadSettings } from "./settings.ts";

const { name, tagline, setting, runBy, settingHome, firstTown } = loadSettings();

/**
 * This game's answers to what the engine asks. Each one it leaves out has a default that is good
 * for plain roleplay: packages/api/src/game/game.ts lists them all.
 */
export const game: Game = {
  name: "blank",
  site: { name, tagline, setting, worldLists: { runBy, settingHome } },
  open: () => ({ places: { town: builtMapPath(firstTown) } }),
};
