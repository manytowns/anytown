import { startServer } from "@manytowns/api/src/start.ts";
import { game } from "./game.ts";

await startServer(game);
