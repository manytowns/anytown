import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { BuildingRecord } from "@manytowns/wa-maps/packs/building-bands.ts";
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

  // Two of its buildings overlap, which the engine refuses. That was so at ca2001cc already, where the
  // settlement came from. When it is redrawn, this should say what it makes.
  it("can't make the settlement, as the engine couldn't either", () => {
    expect(() => legacyRooms({ ...given, legacy: true })).toThrow(/placement conflict/u);
  });
});
