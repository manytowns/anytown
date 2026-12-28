import { describe, expect, it } from "vitest";
import { catalogEntry, folderForSourcePath } from "@manytowns/wa-maps/packs/catalog.ts";
import { SHIPPED_PACKS } from "@manytowns/wa-maps/packs/shipped.ts";
import { compileRoomPlan } from "@manytowns/wa-maps/src/plan/compile-room.ts";
import { compileMapPlan } from "@manytowns/wa-maps/src/plan/compile.ts";
import { SYNTHETIC_PACK } from "@manytowns/wa-maps/src/synthetic-pack.ts";
import { loadSettings } from "../src/settings.ts";
import { TOWNS } from "../src/towns.ts";

const { firstTown } = loadSettings();
const town = TOWNS[firstTown]!();
const options = { slug: firstTown, entityCollections: [] };
const maps = [
  compileMapPlan(town, options).tmj,
  ...town.rooms.map((room) => compileRoomPlan(room, options).tmj),
];

/** The sheets a map draws a tile from. Every map lists far more than it uses. */
function sheetsOf({ layers, tilesets }: (typeof maps)[number]): string[] {
  const tiles = new Set(
    layers.flatMap((layer) => ("data" in layer ? (layer.data as number[]) : [])),
  );
  // The top bits of a tile's number turn it round.
  const used = [...tiles].map((tile) => tile & 0x1fffffff).filter((tile) => tile > 0);
  return tilesets.flatMap(({ name, firstgid, tilecount }) =>
    used.some((tile) => tile >= firstgid && tile < firstgid + tilecount) ? [name] : [],
  );
}

describe("the first town", () => {
  it("has somewhere to arrive, and buildings with rooms", () => {
    expect(town.spawn.length).toBeGreaterThan(0);
    expect(town.rooms.length).toBeGreaterThan(0);
  });

  it("is drawn only with art that may be passed on", () => {
    const packs = new Map(SHIPPED_PACKS.map((pack) => [pack.pack.name, pack]));
    const sheets = new Set(maps.flatMap(sheetsOf));
    // Drawn by the builder itself: markers and walls nobody sees.
    sheets.delete(SYNTHETIC_PACK.name);
    expect(sheets.size).toBeGreaterThan(10);
    for (const sheet of sheets) {
      const from = packs.get(sheet)?.source;
      expect(from, sheet).toBeDefined();
      const folder = folderForSourcePath(from!.image);
      expect(catalogEntry(folder ?? ""), `${sheet} from ${folder}`).toMatchObject({
        shippable: true,
        committable: true,
      });
    }
  });
});
