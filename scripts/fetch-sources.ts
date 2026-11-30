/**
 * Downloads the openly licensed sources into ./sources (not committed).
 * Every source is recorded in sources/manifest.json with its URL, licence and
 * retrieval date — the References page ("Burimet") is generated from it.
 *
 *   npm run sources            (skips sources already downloaded)
 *   npm run sources -- --force (download everything again)
 */
import fs from "node:fs";
import path from "node:path";
import { SOURCES, type SourceId } from "../src/data/sources.js";
// @ts-expect-error no type definitions published for unbzip2-stream
import bunzip2 from "unbzip2-stream";

const DIR = path.join(process.cwd(), "sources");
const UA = "FjaloriShqip/0.1 (open Albanian dictionary project; contact via the GitHub repository)";
const force = process.argv.includes("--force");

type Manifest = Partial<Record<SourceId, { retrieved: string; url: string; items: number }>>;

function readManifest(): Manifest {
  const f = path.join(DIR, "manifest.json");
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
}
function writeManifest(m: Manifest): void {
  fs.writeFileSync(path.join(DIR, "manifest.json"), JSON.stringify(m, null, 2));
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);

/**
 * A download that waits and tries again when a server is busy or refuses for a while (429, 403, 5xx, a dropped
 * connection): Wikimedia throttles shared machines such as GitHub's. Six tries over about four minutes.
 */
async function download(url: string, init?: RequestInit): Promise<Response> {
  let last = "";
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const res = await fetch(url, { ...init, headers: { "User-Agent": UA, ...(init?.headers ?? {}) } });
      if (res.ok) return res;
      last = `HTTP ${res.status}`;
      if (!(res.status === 403 || res.status === 408 || res.status === 429 || res.status >= 500)) break;
    } catch (e) {
      last = String((e as Error)?.cause ?? e);
    }
    console.log(`  ${url.slice(0, 80)}: ${last}, trying again (${attempt}/6)`);
    await sleep(5000 * attempt * attempt);
  }
  throw new Error(`${url.slice(0, 120)} → ${last}`);
}
async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await download(url, { ...init, headers: { Accept: "application/json", ...(init?.headers ?? {}) } });
  return (await res.json()) as T;
}

/** English Wiktionary, Albanian section, as extracted by kaikki.org (wiktextract). */
async function kaikki(m: Manifest): Promise<void> {
  const file = path.join(DIR, "kaikki-albanian.jsonl");
  if (!force && fs.existsSync(file)) {
    console.log("kaikki: already present");
    m["en-wiktionary"] ??= { retrieved: today(), url: SOURCES["en-wiktionary"].downloadUrl!, items: countLines(file) };
    return;
  }
  console.log("kaikki: downloading (~70 MB)…");
  const res = await download(SOURCES["en-wiktionary"].downloadUrl!);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  m["en-wiktionary"] = { retrieved: today(), url: SOURCES["en-wiktionary"].downloadUrl!, items: countLines(file) };
}

function countLines(file: string): number {
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).length;
}

/** Wikidata lexemes in Albanian (CC0). */
async function wikidata(m: Manifest): Promise<void> {
  const file = path.join(DIR, "wikidata-lexemes.json");
  if (!force && fs.existsSync(file)) {
    console.log("wikidata: already present");
    return;
  }
  console.log("wikidata: querying lexemes…");
  const query = `
    SELECT ?l ?lemma ?cat ?catLabel ?sense ?gloss (LANG(?gloss) AS ?glang) WHERE {
      ?l dct:language wd:Q8748 ; wikibase:lemma ?lemma ; wikibase:lexicalCategory ?cat .
      OPTIONAL { ?l ontolex:sense ?sense . ?sense skos:definition ?gloss . FILTER(LANG(?gloss) IN ("en", "sq")) }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }`;
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`;
  const data = await getJson<{ results: { bindings: Record<string, { value: string }>[] } }>(url, { headers: { Accept: "application/sparql-results+json" } });
  const rows = data.results.bindings.map((b) => ({
    id: b.l.value.split("/").pop()!,
    lemma: b.lemma.value,
    category: b.catLabel?.value ?? "",
    gloss: b.gloss?.value ?? null,
    glossLang: b.glang?.value ?? null,
  }));
  fs.writeFileSync(file, JSON.stringify(rows));
  m["wikidata"] = { retrieved: today(), url: "https://query.wikidata.org/", items: new Set(rows.map((r) => r.id)).size };
  console.log(`wikidata: ${rows.length} rows`);
}

/**
 * Albanian Wiktionary: the official Wikimedia dump (one file, gentle on their servers).
 * Only facts (word, part of speech, gender) are used later — not the definitions,
 * because some of them appear to be copied from copyrighted dictionaries.
 */
async function sqWiktionary(m: Manifest): Promise<void> {
  const file = path.join(DIR, "sq-wiktionary.jsonl");
  if (!force && fs.existsSync(file) && fs.statSync(file).size > 5_000_000) {
    console.log("sq.wiktionary: already present");
    return;
  }
  const url = "https://dumps.wikimedia.org/sqwiktionary/latest/sqwiktionary-latest-pages-articles.xml.bz2";
  console.log("sq.wiktionary: downloading the dump (~8 MB)…");
  const res = await download(url);
  const bz2 = path.join(DIR, "sqwiktionary.xml.bz2");
  fs.writeFileSync(bz2, Buffer.from(await res.arrayBuffer()));
  const xml = await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    fs.createReadStream(bz2).pipe(bunzip2()).on("data", (c: Buffer) => chunks.push(c)).on("end", () => resolve(Buffer.concat(chunks).toString("utf8"))).on("error", reject);
  });
  const out: string[] = [];
  for (const page of xml.split("<page>").slice(1)) {
    const ns = page.match(/<ns>(\d+)<\/ns>/)?.[1];
    if (ns !== "0") continue;
    const title = decodeXml(page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "");
    const text = decodeXml(page.match(/<text[^>]*>([\s\S]*?)<\/text>/)?.[1] ?? "");
    if (title && text.includes("Shqip")) out.push(JSON.stringify({ title, text }));
  }
  fs.writeFileSync(file, out.join("\n"));
  fs.unlinkSync(bz2);
  m["sq-wiktionary"] = { retrieved: today(), url, items: out.length };
  console.log(`sq.wiktionary: ${out.length} pages with an Albanian section`);
}

/** Albanian Hunspell spell-checking list (Luan Kelmendi, GPL-2.0+), as shipped with LibreOffice. */
async function hunspell(m: Manifest): Promise<void> {
  const file = path.join(DIR, "hunspell-sq_AL.dic");
  if (fs.existsSync(file) && !force) {
    console.log("hunspell: already present");
    return;
  }
  const base = "https://raw.githubusercontent.com/LibreOffice/dictionaries/master/sq_AL/";
  console.log("hunspell: downloading (~3 MB)…");
  for (const name of ["sq_AL.dic", "README.txt"]) {
    const res = await download(base + name);
    fs.writeFileSync(path.join(DIR, name === "README.txt" ? "hunspell-sq_AL-README.txt" : "hunspell-sq_AL.dic"), Buffer.from(await res.arrayBuffer()));
  }
  const items = Number(fs.readFileSync(file, "utf8").split(/\r?\n/, 1)[0]) || 0;
  m["hunspell-sq"] = { retrieved: today(), url: `${base}sq_AL.dic`, items };
  console.log(`hunspell: ${items} entries`);
}

/** English words of Princeton WordNet 3.0 (WordNet licence), via the Open Multilingual Wordnet:
 *  used to recognise international words (humanitet → humanity). */
async function wordnetEnglish(): Promise<void> {
  const file = path.join(DIR, "wordnet-en", "wn-data-eng.tab");
  if (fs.existsSync(file) && !force) {
    console.log("wordnet: already present");
    return;
  }
  console.log("wordnet: downloading the English word list (~6 MB)…");
  const res = await download("https://raw.githubusercontent.com/omwn/omw-data/main/wns/eng/wn-data-eng.tab");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

function decodeXml(s: string): string {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&");
}

/**
 * The last good copy of each source (sources-previous/, restored from the GitHub Actions cache by the deploy). When a
 * server still refuses after all tries, that copy is used and the run page says so. A source is never left out,
 * since that would quietly drop its words from the dictionary.
 */
const PREVIOUS = path.join(process.cwd(), "sources-previous");
const FILES: Record<string, string[]> = {
  kaikki: ["kaikki-albanian.jsonl"],
  wikidata: ["wikidata-lexemes.json"],
  "sq.wiktionary": ["sq-wiktionary.jsonl"],
  hunspell: ["hunspell-sq_AL.dic", "hunspell-sq_AL-README.txt"],
  wordnet: ["wordnet-en/wn-data-eng.tab"],
};
/** A note on the run page, readable without signing in (check-run annotations). */
const annotate = (level: "error" | "warning", msg: string) => {
  if (process.env.GITHUB_ACTIONS) console.log(`::${level} title=Sources::${msg.replace(/\s+/g, " ")}`);
};
function usePrevious(name: string): boolean {
  const files = FILES[name] ?? [];
  if (!files.length || !files.every((f) => fs.existsSync(path.join(PREVIOUS, f)))) return false;
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(DIR, f)), { recursive: true });
    fs.copyFileSync(path.join(PREVIOUS, f), path.join(DIR, f));
  }
  return true;
}

(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  const m = readManifest();
  const steps: [string, () => Promise<void>][] = [
    ["kaikki", () => kaikki(m)],
    ["wikidata", () => wikidata(m)],
    ["sq.wiktionary", () => sqWiktionary(m)],
    ["hunspell", () => hunspell(m)],
    ["wordnet", () => wordnetEnglish()],
  ];
  let failed = false;
  for (const [name, run] of steps) {
    try {
      await run();
    } catch (e) {
      const why = String((e as Error)?.message ?? e);
      if (usePrevious(name)) {
        console.log(`${name}: ${why}. Using the last good copy.`);
        annotate("warning", `${name} could not be downloaded (${why}), the last good copy was used`);
      } else {
        console.error(`${name}: ${why}`);
        annotate("error", `${name} could not be downloaded: ${why}`);
        failed = true;
      }
    }
    writeManifest(m);
  }
  if (failed) process.exit(1);
  console.log("done:", JSON.stringify(m, null, 2));
})();
