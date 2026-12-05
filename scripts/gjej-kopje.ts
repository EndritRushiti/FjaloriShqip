/**
 * Gjej kopje: picks random descriptions written by the project and makes a page of search links
 * for their exact wording, leaving out fjalorishqip.org. A result on another site means that site
 * copied the text, so check that it credits FjaloriShqip as CC BY-SA 4.0 requires.
 *
 *   npm run kopje            → 20 descriptions
 *   npm run kopje -- 40      → 40 descriptions
 *
 * Writes kontroll-kopjesh.html (not committed). Open it and click the links one by one;
 * no search engine is queried automatically.
 */
import { readFileSync, writeFileSync } from "node:fs";

const n = Math.max(1, Number(process.argv[2]) || 20);
const rows = readFileSync("pershkrime/pershkrime.tsv", "utf8")
  .split("\n")
  .filter((l) => l && !l.startsWith("#"))
  .map((l) => l.split("\t"))
  .map((c) => [c[0], longestSentence(c[1] ?? "")])
  .filter((c) => c[1].split(/\s+/).length >= 8);

/** The longest sentence that is prose written by the project, not a template line ("Fjalë toske (Dozon)", "formë tjetër e …"). */
function longestSentence(text: string): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter((x) => !/\(|Fjalë (toske|gege|arbëreshe|arvanitase)|formë (tjetër|e vjetër|dialektore)|shih |→/i.test(x))
    .sort((a, b) => b.length - a.length)[0] ?? "";
}

const pick: string[][] = [];
const seen = new Set<number>();
while (pick.length < Math.min(n, rows.length)) {
  const i = Math.floor(Math.random() * rows.length);
  if (!seen.has(i)) { seen.add(i); pick.push(rows[i]); }
}

/** A run of 8 words from the middle of the description: specific enough to be ours, short enough to survive small edits. */
function phrase(text: string): string {
  const w = text.replace(/["“”«»]/g, "").split(/\s+/);
  const start = Math.max(0, Math.floor((w.length - 8) / 2));
  return w.slice(start, start + 8).join(" ").replace(/[.,;:!?]+$/, "");
}

const h = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const q = (p: string) => encodeURIComponent(`"${p}" -site:fjalorishqip.org`);
const day = new Date().toISOString().slice(0, 10);

const items = pick.map(([word, text]) => {
  const p = phrase(text);
  return `<li><b>${h(word)}</b> — “${h(p)}”<br>
  <a href="https://www.google.com/search?q=${q(p)}" target="_blank">Google</a> ·
  <a href="https://www.bing.com/search?q=${q(p)}" target="_blank">Bing</a> ·
  <a href="https://duckduckgo.com/?q=${q(p)}" target="_blank">DuckDuckGo</a></li>`;
});

writeFileSync("kontroll-kopjesh.html", `<!doctype html><meta charset="utf-8"><title>Kontroll kopjesh ${day}</title>
<style>body{font:16px/1.5 system-ui;max-width:860px;margin:40px auto;padding:0 20px}li{margin:0 0 14px}</style>
<h1>Kontroll kopjesh, ${day}</h1>
<p>Klikoni lidhjet. Nëse një faqe tjetër ka të njëjtat fjalë, shikoni nëse e përmend FjaloriShqip me lidhje.
Nëse jo, ruani adresën dhe një pamje të faqes me datë, pastaj kërkoni heqjen.</p>
<ol>${items.join("\n")}</ol>`);
console.log(`kontroll-kopjesh.html, ${pick.length} përshkrime`);
