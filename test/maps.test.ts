import { describe, expect, it } from "vitest";
import { wayOutTo } from "@manytowns/wa-maps/src/plan/bundle.ts";
import { game } from "../src/game.ts";
import { maps } from "../src/maps/templates.ts";
import { loadSettings } from "../src/settings.ts";
import { TOWNS } from "../src/towns.ts";

const ROAD = wayOutTo("maps/town.wam");
const made = (id: string, road?: string) =>
  maps.templates!.find((template) => template.id === id)!.plan({ name: "Harbor", road });

describe("what the Maps page offers", () => {
  it("is this game's own street and town, handed to the engine", async () => {
    const parts = await game.open!({} as never);
    expect(parts.maps).toBe(maps);
    expect(maps.templates!.map(({ id }) => id)).toEqual(["street", "town"]);
  });

  it("gives a new map the name staff chose", async () => {
    for (const id of ["street", "town"]) expect((await made(id)).name).toBe("Harbor");
  });

  it("leads a new map to the town only when there is one", async () => {
    for (const id of ["street", "town"]) {
      const ways = (plan: Awaited<ReturnType<typeof made>>) =>
        plan.areas.filter(({ name }) => name === "way-out").map(({ exit }) => exit?.url);
      expect(ways(await made(id, ROAD))).toEqual([ROAD]);
      expect(ways(await made(id))).toEqual([]);
    }
  });

  it("keeps the address that saved games have for the first town", () => {
    expect(loadSettings().firstTown).toBe("starter-town");
    expect(Object.keys(TOWNS)).toContain("starter-town");
    expect(maps.offered.map(({ slug }) => slug)).toEqual(["starter-town"]);
  });
});
