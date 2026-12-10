import { describe, expect, it } from "vitest";
import { LIDHJE_SHARDS, lidhjeShard } from "../scripts/lib/lidhje.js";

describe("lidhjeShard (the shared file of a word's family card and map)", () => {
  it("gives the same file for the same word, also when the letters are decomposed", () => {
    expect(lidhjeShard("brekë")).toBe(lidhjeShard("brekë"));
    expect(lidhjeShard("brekë")).toBe(lidhjeShard("brekë"));
  });
  it("is three hex digits within the number of files", () => {
    for (const w of ["re", "nuse", "mollë", "moghë", "ç", "bishtarredh"]) {
      const id = lidhjeShard(w);
      expect(id).toMatch(/^[0-9a-f]{3}$/);
      expect(parseInt(id, 16)).toBeLessThan(LIDHJE_SHARDS);
    }
  });
  it("spreads words over the files", () => {
    const ids = new Set(Array.from({ length: 2000 }, (_, i) => lidhjeShard(`fjala${i}`)));
    expect(ids.size).toBeGreaterThan(1500);
  });
});
