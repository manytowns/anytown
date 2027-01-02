import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { BuildingRecord } from "@manytowns/wa-maps/packs/building-bands.ts";
import { lintTmj, reachabilityErrors, validateWam } from "@manytowns/wa-maps/src/validate.ts";
import type { TmjMap } from "@manytowns/wa-maps/src/tmj.ts";
import type { WamFile } from "@manytowns/wa-maps/src/wam.ts";
import { buildHub } from "../src/maps/legacy/hub.ts";
import { legacyRooms } from "../src/maps/legacy/rooms.ts";

const given = {
  entityCollections: [],
  roomBuildings: {},
  legacy: false,
  viewerUrl: "https://app.example/characters",
};
const digest = ({ tmj, wam }: { tmj: unknown; wam: unknown }) =>
  createHash("sha256").update(JSON.stringify({ tmj, wam })).digest("hex").slice(0, 16);

describe("the rooms the engine's map build used to make", () => {
  it("still makes the same sandbox, at the same address", () => {
    const rooms = legacyRooms(given);
    expect(rooms.map(({ path }) => path)).toEqual(["sandbox/build-sandbox"]);
    // What the engine's own code made at ca2001cc.
    expect(digest(rooms[0]!)).toBe("777b4d1bf1413225");
  });

  it("keeps what staff built in the sandbox", () => {
    const building: BuildingRecord = {
      x: 3,
      y: 14,
      kind: "timber",
      depth: 1,
      width: 6,
      floors: [{ family: "boards-rust" }],
      roofFamily: "tile-rust",
      roofRecipe: "steep-gable",
    };
    const [room] = legacyRooms({
      ...given,
      roomBuildings: { "sandbox/build-sandbox": [building] },
    });
    expect(digest(room!)).not.toBe("777b4d1bf1413225");
  });

  it("still makes the same outpost", async () => {
    const { buildOutpost } = await import("../src/maps/legacy/outpost.ts");
    const room = buildOutpost({ hubUrl: "../hub/settlement.wam", entityCollections: [] });
    expect(digest(room)).toBe("e93cd5621c979c2e");
  });

  // Three things in it stand in something else, which the engine refuses. That was so at ca2001cc
  // already, where the settlement came from.
  it("still can't make the settlement as it was, as the engine couldn't either", () => {
    const { viewerUrl, entityCollections } = given;
    const from = { viewerUrl, entityCollections, lobbyUrl: "../lobby/module-lobby.wam" };
    expect(() => buildHub(from)).toThrow(/placement conflict/u);
  });

  it("makes the settlement with those three things moved clear", () => {
    const rooms = legacyRooms({ ...given, legacy: true });
    expect(rooms.map(({ path, ...room }) => [path, digest(room)])).toEqual([
      ["sandbox/build-sandbox", "777b4d1bf1413225"],
      ["hub/settlement", "78d6454c256e294a"],
      ["demo/outpost", "e93cd5621c979c2e"],
    ]);
  });

  it("makes older rooms that pass the engine's checks and can be walked through", () => {
    for (const { path, tmj, wam } of legacyRooms({ ...given, legacy: true })) {
      const map = tmj as TmjMap;
      const errors = [
        ...lintTmj(map),
        ...validateWam(wam),
        ...reachabilityErrors(map, wam as WamFile),
      ];
      expect(errors, path).toEqual([]);
    }
  });
});
