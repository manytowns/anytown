import {
  STARTER_TOWN_SLUG,
  starterTownPlan,
} from "@manytowns/api/src/map-templates/starter-town.ts";
import type { MapPlan } from "@manytowns/wa-maps/src/plan/map-plan.ts";

/** The towns this game can open with, by the name `firstTown` has in settings.json. */
export const TOWNS: Readonly<Record<string, () => MapPlan>> = {
  [STARTER_TOWN_SLUG]: starterTownPlan,
};

/** Who stands by the campfire of the first town, and what they say to whoever comes near. */
export const GREETER = {
  name: "Robin",
  x: 29,
  y: 18,
  lines: [
    "Hello, and welcome. Sit down by the fire if you like.",
    "The notice board is just over there. Two of the houses have nobody in them yet.",
  ],
};
