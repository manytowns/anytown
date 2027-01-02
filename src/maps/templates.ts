import type { TownMaps } from "@manytowns/api/src/game/maps.ts";
import { NO_GAME_ROOMS } from "@manytowns/wa-maps/src/game-rooms.ts";
import { starterStreetPlan, withWayOut } from "./starter-street.ts";
import { STARTER_TOWN_SLUG, starterTownPlan } from "./starter-town.ts";

/** Where the starter town's road meets the edge, for a copy that joins another map. */
const STARTER_TOWN_EXIT = { x: 1, y: 17, w: 1, h: 2 };

/**
 * What the Maps page offers beside empty ground. Take one out, or add your own: a map that was made
 * from one is a map by itself, and stays as it is.
 */
export const maps: TownMaps = {
  inEveryRoom: NO_GAME_ROOMS,
  offered: [
    { slug: STARTER_TOWN_SLUG, label: "Open the starter town as a map", plan: starterTownPlan },
  ],
  templates: [
    {
      id: "street",
      name: "A small street",
      about: "A road, three houses and trees",
      plan: ({ name, road }) => starterStreetPlan(name, road),
    },
    {
      id: "town",
      name: "A copy of the starter town",
      about: "Six buildings with rooms inside",
      plan: ({ name, road }) => ({
        ...withWayOut(starterTownPlan(), road, STARTER_TOWN_EXIT),
        name,
      }),
    },
  ],
};
