import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("the upgrade steps in README.md", () => {
  it("name every file that the new game.ts and towns.ts need", () => {
    const upgrade = read("README.md").split("## From an earlier Anytown")[1] ?? "";
    const copied = /^2\. Copy .*?\.(?:\s|$)/msu.exec(upgrade)?.[0] ?? "";
    const needed = ["src/game.ts", "src/towns.ts"].flatMap((file) => [
      file,
      ...[...read(file).matchAll(/from "\.\/([^"]+)"/gu)].map(([, path]) =>
        // A folder is copied whole.
        path!.includes("/") ? `src/${path!.split("/")[0]}/` : `src/${path}`,
      ),
    ]);
    expect(needed).toContain("src/settings.ts");
    for (const file of needed) expect(copied).toContain(`\`${file}\``);
  });
});
