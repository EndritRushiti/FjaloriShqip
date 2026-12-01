import { describe, expect, it } from "vitest";
import type { ReportBucket } from "../src/worker/report.js";
import { handleWords, readList, reviewMail } from "../src/worker/fjalet.js";

const NOW = Date.parse("2026-12-01T10:00:00Z");
const good = (extra: Record<string, unknown> = {}) => ({
  t: NOW - 20_000, website: "", consent: true, dialect: "arberesh", village: "Piana degli Albanesi (Hora e Arbëreshëvet)", name: "",
  rows: [{ word: "biret", meaning: "si perde", standard: "humbet", example: "" }, { word: "zbier", meaning: "", standard: "humb", example: "" }],
  ...extra,
});
function memory(): ReportBucket & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    get: async (k) => (store.has(k) ? { text: async () => store.get(k)! } : null),
    put: async (k, v) => void store.set(k, v),
    delete: async (k) => void (Array.isArray(k) ? k : [k]).forEach((x) => store.delete(x)),
    list: async ({ prefix }) => ({ objects: [...store.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })), truncated: false }),
  };
}

describe("word lists from speakers (/fjalet)", () => {
  it("accepts several words, each with a meaning or a standard word", () => {
    const l = readList(good(), NOW);
    expect("error" in l).toBe(false);
    if (!("error" in l)) expect(l.rows.map((r) => r.word)).toEqual(["biret", "zbier"]);
  });
  it("skips empty cards and refuses a word with neither meaning nor standard word", () => {
    expect(readList(good({ rows: [{ word: "", meaning: "", standard: "" }, { word: "biret", meaning: "x" }] }), NOW)).toMatchObject({ rows: [{ word: "biret" }] });
    expect(readList(good({ rows: [{ word: "biret" }] }), NOW)).toEqual({ error: "meaning" });
    expect(readList(good({ rows: [] }), NOW)).toEqual({ error: "rows" });
  });
  it("needs consent, refuses robots and posts sent too fast", () => {
    expect(readList(good({ consent: false }), NOW)).toEqual({ error: "consent" });
    expect(readList(good({ website: "http://spam" }), NOW)).toEqual({ error: "spam" });
    expect(readList(good({ t: NOW - 500 }), NOW)).toEqual({ error: "too-fast" });
  });
  it("cuts long fields and removes control characters", () => {
    const l = readList(good({ rows: [{ word: "a\u0007b".padEnd(200, "x"), meaning: "m" }] }), NOW);
    if ("error" in l) throw new Error(l.error);
    expect(l.rows[0].word.length).toBeLessThanOrEqual(60);
    expect(l.rows[0].word).not.toMatch(/\u0007/);
  });
  it("stores the list privately and writes a review email", async () => {
    const b = memory();
    const req = new Request("https://fjalorishqip.org/fjalet", { method: "POST", body: JSON.stringify(good()), headers: { "Content-Type": "application/json" } });
    const res = await handleWords(req, b, undefined, undefined, new Date(NOW));
    expect(await res.json()).toEqual({ ok: true, words: 2 });
    expect([...b.store.keys()].some((k) => k.startsWith("fjalet/2026-12-01/"))).toBe(true);
    const l = readList(good(), NOW);
    if ("error" in l) throw new Error(l.error);
    const mail = reviewMail(l, "editor@example.org", "fjalet/x.json", new Date(NOW));
    const body = Buffer.from(mail.split("\r\n\r\n")[1].replace(/\r\n/g, ""), "base64").toString("utf8");
    expect(body).toContain("biret");
    expect(body).toContain("në standard: humbet");
  });
  it("tells robots it worked but stores nothing", async () => {
    const b = memory();
    const req = new Request("https://fjalorishqip.org/fjalet", { method: "POST", body: JSON.stringify(good({ website: "x" })) });
    const res = await handleWords(req, b, undefined, undefined, new Date(NOW));
    expect(await res.json()).toEqual({ ok: true });
    expect(b.store.size).toBe(0);
  });
});
