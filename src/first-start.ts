/** Makes the first town and puts somebody in it. start.sh runs this on every start. */
import { firstStart } from "@manytowns/api/src/first-start/first-start.ts";
import { configFor } from "@manytowns/api/src/start.ts";
import { createDb } from "@manytowns/db";
import { NO_GAME_ROOMS } from "@manytowns/wa-maps/src/game-rooms.ts";
import { game } from "./game.ts";
import { loadSettings } from "./settings.ts";
import { GREETER, TOWNS } from "./towns.ts";

const config = configFor(game);
const { firstTown } = loadSettings();
const { db, pool } = createDb(config.databaseUrl);
try {
  await firstStart({
    config,
    db,
    town: { slug: firstTown, plan: TOWNS[firstTown]!(), greeter: GREETER },
    pictures: process.env.MAP_PICTURES ?? "assets/map-sheets",
    inEveryRoom: { ...NO_GAME_ROOMS, ...(game.props ? { props: game.props } : {}) },
  });
} finally {
  await pool.end();
}
