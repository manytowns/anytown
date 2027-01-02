import type { BuildingRecord } from "@manytowns/wa-maps/packs/building-bands.ts";
import type { RoomOut } from "@manytowns/wa-maps/src/game-maps.ts";
import type { WamEntityCollection } from "@manytowns/wa-maps/src/wam.ts";
import { buildHub } from "./hub.ts";
import { buildOutpost } from "./outpost.ts";
import { buildBuildSandbox } from "./sandbox.ts";

const LOBBY = "../lobby/module-lobby.wam";
const SANDBOX = "sandbox/build-sandbox";

/**
 * Rooms the engine's map build made before they moved here, at the addresses they always had. Anytown
 * uses none of them. They are for a game with a map build of its own (GameMaps in the engine) whose
 * saved world still has them: give `rooms` there what this returns. The settlement has three things
 * moved, or the engine would refuse it (`withoutOverlap` in hub.ts). A world's saved rooms stay as they are.
 */
export function legacyRooms(from: {
  entityCollections: readonly WamEntityCollection[];
  /** What staff built, by a room's address without "maps/" and ".wam". */
  roomBuildings: Readonly<Record<string, readonly BuildingRecord[]>>;
  /** Also the settlement and the outpost, which were left out unless a build asked for them. */
  legacy: boolean;
  /** Where the settlement's sign about characters leads. */
  viewerUrl: string;
}): RoomOut[] {
  const { entityCollections, roomBuildings, legacy, viewerUrl } = from;
  const buildings = roomBuildings[SANDBOX];
  const sandbox = buildBuildSandbox({
    lobbyUrl: LOBBY,
    entityCollections,
    ...(buildings ? { buildings } : {}),
  });
  if (!legacy) return [{ path: SANDBOX, ...sandbox }];
  return [
    { path: SANDBOX, ...sandbox },
    {
      path: "hub/settlement",
      ...buildHub({ viewerUrl, lobbyUrl: LOBBY, entityCollections, withoutOverlap: true }),
    },
    {
      path: "demo/outpost",
      ...buildOutpost({ hubUrl: "../hub/settlement.wam", entityCollections }),
    },
  ];
}
