/**
 * Generates the static website and the static JSON API into ./dist.
 *   npm run build
 * Everything is plain HTML/CSS/JS so it can be hosted for free (GitHub Pages).
 */
import fs from "node:fs";
import path from "node:path";
import type { Dialect, Entry, Sense, Word } from "../src/data/model.js";
import { ALPHABET, compareSq, DIALECTS, firstLetter, foldKey, POS_EN, POS_SQ } from "../src/data/model.js";
import { SOURCE_STORIES, type SourceKind, type SourceStory } from "../src/data/burimet-histori.js";
import { SOURCES, type SourceId } from "../src/data/sources.js";
import { bi, escapeHtml as h, t } from "../src/site/i18n.js";
import { icon } from "../src/site/icons.js";
import { HEAD_SCRIPT } from "../src/site/security.js";
import { type MapForm, PLACES, placeList, wordMapSvg } from "../src/site/harta.js";
import { FORM_TAG_SQ, formsHtml } from "../src/site/tables.js";
import { addDays, calendar, type DailyDay, dayOf, hash, shuffled, todayInAlbania } from "./lib/daily.js";
import { deriveMeaning } from "./lib/derive-meaning.js";
import { inflectedForm, lev, onMap, plainOfInflected, sameWord, standardReading } from "./lib/inflected-form.js";
import { lidhjeShard } from "./lib/lidhje.js";
import { relatedMeaning } from "./lib/related-meaning.js";
import { HIDDEN_TAGS, LANGUAGE_SQ, TAG_SQ } from "./lib/labels.js";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
/** Like bi(), for text that already holds HTML (links, italics). */
const biHtml = (sq: string, en: string) => `<span data-ui="sq">${sq}</span><span data-ui="en">${en}</span>`;
const BASE = (process.env.BASE_PATH ?? "").replace(/\/$/, ""); // e.g. "/fjalorishqip" on GitHub Pages project sites
const SITE_URL = process.env.SITE_URL ?? "";
const PAGE_SIZE = 400;
/** Minimum use (Wikipedia + scaled MaCoCu) for the word of the day / hour. */
const FEATURED_MIN_USE = 400;
/** …and exactly this spelling at least this often in Wikipedia. */
const FEATURED_MIN_WIKIPEDIA = 100;
/** Minimum use of the standard word behind a dialect word of the day (the reader should know it). */
const DAILY_MIN_USE = 2000;
const NOINDEX = process.env.NOINDEX === "1"; // test hosting: keep out of search engines

const words: Word[] = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "fjalori.json"), "utf8"));
/** Words without ë that have a twin with ë (bute: butë, pune: punë): their web counts mostly belong to the twin. */
const E_TWIN = (() => {
  const withE = new Set(words.filter((w) => w.word.includes("ë")).map((w) => w.word.replace(/ë/g, "e")));
  return new Set(words.filter((w) => !w.word.includes("ë") && withE.has(w.word)).map((w) => w.word));
})();
const stats = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "stats.json"), "utf8"));
// a meaning with ";" reads as notes: English meanings take a comma ("to graduate, to absolve"), Albanian ones a
// full stop and a capital letter. data/fjalori.json keeps its own punctuation; the pages and the API show this.
for (const w of words)
  for (const e of w.entries)
    for (const s of e.senses)
      if (s.gloss.includes(";"))
        s.gloss = s.lang === "en"
          ? s.gloss.replace(/\s*;\s*/g, ", ").replace(/,\s*$/, "")
          : s.gloss.replace(/\s*;\s*(\S)/g, (_, c: string) => `. ${c.toUpperCase()}`).replace(/\s*;\s*$/, "");
const byWord = new Map(words.map((w) => [w.word, w]));
const position =new Map(words.map((w, i) => [w.word, i])); // words are in Albanian alphabetical order
const letterCounts = new Map(ALPHABET.map((l) => [l, 0]));
for (const w of words) letterCounts.set(firstLetter(w.word), (letterCounts.get(firstLetter(w.word)) ?? 0) + 1);

/** Informal or children's English words and the meaning they stand for, so mami ("mom") joins nënë ("mother"). */
const SAME_AS: Record<string, string> = {
  mom: "mother", mum: "mother", mommy: "mother", mama: "mother", mamma: "mother", momma: "mother", ma: "mother",
  dad: "father", daddy: "father", papa: "father", pa: "father",
  granny: "grandmother", grandma: "grandmother", gran: "grandmother", nana: "grandmother",
  grandpa: "grandfather", granddad: "grandfather", grandad: "grandfather",
  kid: "child", bro: "brother", sis: "sister", buddy: "friend", pal: "friend",
  tummy: "belly", doggy: "dog", doggie: "dog", kitty: "cat", bunny: "rabbit",
  hubby: "husband", auntie: "aunt", aunty: "aunt", hi: "hello", hey: "hello", bye: "goodbye",
};
// ── words with the same meaning ──────────────────────────────────────────────
// From synonyms listed by Wiktionary (both directions) and from words whose English meaning is
// the same (nënë, mëmë, ëmë: "mother"). A meaning shared by very many words is too general to use.
const primaryKeys = new Map<string, string[]>();
const secondaryKeys = new Map<string, string[]>();
/** Every English meaning of a word, to check that a listed synonym really shares one. */
const allKeys = new Map<string, Set<string>>();
const byPrimary = new Map<string, string[]>();
const bySecondary = new Map<string, string[]>();
const listedSynonyms = new Map<string, Set<string>>();
const push = <K, V>(m: Map<K, V[]>, k: K, v: V) => (m.get(k) ?? m.set(k, []).get(k)!).push(v);
const link2 = (a: string, b: string) => (listedSynonyms.get(a) ?? listedSynonyms.set(a, new Set()).get(a)!).add(b);
// "b lists a as a synonym": used for a only when they also share an English meaning
const reverseSynonyms = new Map<string, Set<string>>();
const reverse = (a: string, b: string) => (reverseSynonyms.get(a) ?? reverseSynonyms.set(a, new Set()).get(a)!).add(b);
/**
 * English words with several unrelated meanings (trial: a court case or a test; table: furniture or a list;
 * goal: in football or in life). Two Albanian words that share only such a word are not the same meaning.
 */
const AMBIGUOUS = new Set([
  "trial", "seize", "draw", "party", "scale", "board", "floor", "plate", "shot", "bond", "pole", "appearance",
  "qualify", "transfer", "submit", "break", "drop", "table", "goal", "rest", "face", "case", "present", "fair",
  "light", "right", "fine", "bark", "bat", "spring", "watch", "letter", "ring", "club", "mine", "pitch", "train",
  "interest", "order", "note", "sentence", "charge", "cell", "file", "key", "mark", "park", "race", "sound",
  "state", "suit", "tie", "wave", "well", "deal", "express", "match", "bank", "lead", "post", "stock", "bill",
  "plant", "date", "fit", "figure", "form", "issue", "line", "point", "power", "court", "count", "cross",
  "degree", "field", "glass", "ground", "head", "lap", "lie", "list", "nail", "pound", "pupil",
  "range", "record", "rock", "row", "ruler", "seal", "second", "sign", "space", "staff", "stamp", "stand",
  "step", "stick", "story", "strike", "tip", "track", "trunk", "volume", "will", "yard", "include",
  "imply", ]);
/** For each word, each English meaning and the words Wiktionary adds in brackets ("*" when one use has none). */
const qualifiers = new Map<string, Map<string, Set<string>>>();
const QUAL_STOP = new Set(["the", "and", "for", "with", "that", "from", "into", "something", "someone", "being", "used", "other", "also", "kind", "type", "especially", "usually"]);
function englishQualifiers(glosses: string[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const g of glosses) {
    const words = [...g.matchAll(/\(([^)]*)\)/g)].flatMap((m) => m[1].toLowerCase().split(/[^a-z]+/)).filter((x) => x.length >= 4 && !QUAL_STOP.has(x));
    for (const key of englishKeys([g])) {
      const set = out.get(key) ?? out.set(key, new Set()).get(key)!;
      if (!words.length) set.add("*");
      for (const x of words) set.add(x);
    }
  }
  return out;
}
for (const w of words) {
  if (w.unverified) continue;
  // Albanet's "meaning" is a list of English words for a whole concept (theater, theatre, house):
  // too loose to compare meanings, so only Albanet's own groups are used for those words
  const glosses = w.entries.flatMap((e) => e.senses).filter((s) => s.lang === "en" && s.source !== "albanet" && s.source !== "auto").map((s) => s.gloss);
  const first = englishKeys(glosses.slice(0, 1));
  const other = englishKeys(glosses.slice(1, 3)).filter((k) => !first.includes(k));
  primaryKeys.set(w.word, first);
  secondaryKeys.set(w.word, other);
  allKeys.set(w.word, new Set(englishKeys(glosses)));
  for (const k of first) push(byPrimary, k, w.word);
  for (const k of other) push(bySecondary, k, w.word);
  for (const e of w.entries) for (const s of e.synonyms ?? []) if (byWord.has(s)) (link2(w.word, s), reverse(s, w.word));
  qualifiers.set(w.word, englishQualifiers(glosses));
}
/**
 * Corrections by an editor (korrigjime/sinonime.txt and jo-sinonime.txt, "fjala | fjala"): words that share a
 * meaning although the English does not show it (kompeticion | garë), and words that must never be linked although
 * their English matches (kompeticion | konkurrencë: "competition" is both a sports contest and market rivalry).
 */
const notSame = new Set<string>();
/** Pairs an editor linked: always the same meaning, whatever the English says. */
const editorSame = new Set<string>();
for (const [file, apply] of [
  ["sinonime.txt", (a: string, b: string) => (link2(a, b), link2(b, a), editorSame.add(`${a}|${b}`), editorSame.add(`${b}|${a}`))],
  ["jo-sinonime.txt", (a: string, b: string) => (notSame.add(`${a}|${b}`), notSame.add(`${b}|${a}`))],
] as const) {
  const f = path.join(ROOT, "korrigjime", file);
  if (!fs.existsSync(f)) continue;
  for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
    const [a, b] = line.split("#")[0].split("|").map((x) => x?.trim());
    if (a && b && byWord.has(a) && byWord.has(b)) apply(a, b);
  }
}
for (const key of notSame) {
  const [a, b] = key.split("|");
  listedSynonyms.get(a)?.delete(b);
  reverseSynonyms.get(a)?.delete(b);
}
/**
 * Two words share an English meaning only when what Wiktionary adds in brackets agrees: "competition (sports)"
 * (kompeticion) is not "competition (contest for a prize or award)" (konkurs). A meaning without brackets fits any.
 */
/**
 * The Albanian check on an English match. English has many words with unrelated meanings ("butt" is a bum,
 * a barrel and a shooting range), so bythë, bute and poligon shared "butt" and showed as one family. Two words
 * linked only through English must also agree in Albanian: their descriptions share a word (or a word one step
 * away, through that word's own description), or they share two English meanings, or the shared English word is
 * the first meaning of both. A word without a description is not judged.
 */
const SQ_STOP = new Set("një ose edhe për që dhe nga tjetër diçka dikush dikujt diçkaje është janë kur ku me pa si më të së te tek nuk por kjo ky këtë atë ato ata bëj bën bëhet mund duhet shumë pak në ndonjë gjë gjëja gjëje vend vendi formë fjalës fjala fjalë arbëreshe gege toske arvanitase trajtë tjetër standarde pjesë pjesa lloj llojit zakonisht ndryshe njeri njeriu bëhem kthej mënyrë krahinore".split(" "));
const SQ_STEM_STOP = new Set(["drejt", "mire", "mires", "dike", "shume", "tjere"]);
const sqStem = (x: string) => x.toLowerCase().replace(/ë/g, "e").slice(0, 5);
const sqBody = (x: Word | undefined) => (x?.description?.text ?? "").replace(/^(Formë|Trajtë|Fjalë)[^«.]*(«[^»]+»)?[^.]*?[.:]\s*/, "");
// the first meaning only: "Kap me sy diçka. Edhe e kuptoj …" is "see", the "kuptoj" after "Edhe" is another meaning
const sqFirst = (x: Word | undefined) => sqBody(x).split(/\.\s+|;\s*/)[0].split(/,?\s*\bedhe\b/i)[0];
const sqWords = (x: Word | undefined) => [
  ...sqFirst(x).toLowerCase().split(/[^a-zçë]+/).filter((y) => y.length >= 4 && !SQ_STOP.has(y)),
  ...[...(x?.description?.text ?? "").matchAll(/«([^»]+)»/g)].map((m) => m[1]),
  ...(x?.variantOf ?? []).map((v) => v.word),
];
const sqHead = (y: string) => {
  for (const c of [y, y.replace(/on$/, "oj"), y.replace(/en$/, "ej"), y.replace(/et$/, ""), y.replace(/n$/, "j"), y.replace(/het$/, "hem"), y + "ë"]) if (byWord.has(c)) return byWord.get(c);
};
const sqCache = new Map<string, Set<string> | null>();
function sqMeaning(word: string): Set<string> | null {
  if (sqCache.has(word)) return sqCache.get(word)!;
  const x = byWord.get(word);
  const first = sqWords(x);
  let out: Set<string> | null = null;
  if (first.length) {
    out = new Set([...first.map(sqStem), sqStem(word)]);
    for (const y of first) { const hw = sqHead(y); if (hw && hw.word !== word) for (const z of sqWords(hw)) out.add(sqStem(z)); }
    // stems too common to show a shared meaning: "i drejtohem dikujt" (përshëndet) and "drejtoj" (qeveris)
    for (const s of SQ_STEM_STOP) if (s !== sqStem(word)) out.delete(s);
  }
  sqCache.set(word, out);
  return out;
}
function albanianAgrees(a: string, b: string, key: string): boolean {
  const A = sqMeaning(a), B = sqMeaning(b);
  if (!A || !B) return true;
  for (const x of A) if (B.has(x)) return true;
  // both are described in Albanian and the descriptions share nothing: only the same FIRST English meaning
  // still links them. Two shared English words did before, and linked shoh with konsideroj and akordoj
  // (see, consider, regard) and ndjerë with afër (at, near).
  // …and only when neither narrows it in brackets: vepër "piece (artistic)" is not copë "piece"
  const plain = (x: string) => { const q = qualifiers.get(x)?.get(key); return !q?.size || q.has("*"); };
  return primaryKeys.get(a)?.[0] === key && primaryKeys.get(b)?.[0] === key && plain(a) && plain(b);
}
function sameSense(a: string, b: string, key: string): boolean {
  if (!albanianAgrees(a, b, key) && lev(a, b) > Math.floor(Math.max(a.length, b.length) * 0.4)) return false;
  const qa = qualifiers.get(a)?.get(key), qb = qualifiers.get(b)?.get(key);
  // an English word with several unrelated meanings links two words only when both brackets say which one
  // (trial: gjyq or provë); another shared meaning, or a listed synonym, still links them
  // two spellings of one word (drandofillë, drantofillë) always share their meaning
  if (AMBIGUOUS.has(key) && (!qa || !qb || qa.has("*") || qb.has("*"))) return lev(a, b) <= Math.floor(Math.max(a.length, b.length) * 0.4);
  if (!qa || !qb || qa.has("*") || qb.has("*")) return true;
  const stem = (x: string) => x.slice(0, 5);
  const sb = new Set([...qb].map(stem));
  return [...qa].some((x) => sb.has(stem(x)));
}
const TOO_GENERAL = 25;

// ── the Albanian meaning decides the family ──────────────────────────────────
// A description names what a word means: «bythë» in "Formë arbëreshe e fjalës «bythë»", Shushunjë in "Shushunjë.",
// Fuçi and govatë in "Fuçi, govatë, enë e madhe prej druri." Two words belong together when one names the other or
// both name the same word, so families follow the Albanian and not an English word with several meanings
// ("butt": bythë, bute, poligon). What comes after "edhe" or in a later sentence is another meaning of the word.
const SQ_DEFS = new Map<string, Set<string>>();
const SQ_OTHER = new Map<string, Set<string>>();
const SQ_DEFINED_BY = new Map<string, Set<string>>();
const SQ_LABELS = new Set("parafjalë lidhëz pjesëz ndajfolje përemër pasthirrmë folje emër mbiemër nyje numëror trajtë formë fjalë gegërisht toskërisht arbërisht".split(" "));
const sqItems = (part: string, self: string) => {
  const out: string[] = [];
  for (const item of part.split(",")) {
    const x = item.trim().replace(/^(i|e|të|së)\s+/, "").replace(/^«|»$/g, "");
    if (!x || /\s/.test(x)) continue;
    // "Parafjalë, në pjesën e brendshme": a grammar label, not a meaning (it linked brenda, midis, përveç and nëpër)
    if (SQ_LABELS.has(x.toLowerCase())) continue;
    const hw = sqHead(x.toLowerCase());
    if (hw && hw.word !== self && !hw.unverified) out.push(hw.word);
  }
  return out;
};
const sqSplit = (text: string) => {
  const body = text.replace(/^(Formë|Trajtë|Fjalë)[^«.]*(«[^»]+»)?[^.]*?[.:]\s*/, "");
  const [first = "", ...rest] = body.split(/\.\s+|;\s*/);
  const [main = "", ...more] = first.split(/,?\s*\bedhe\b,?\s*/);
  return { main: main.replace(/\.$/, ""), rest: [...more, ...rest].join(",").replace(/\./g, ",") };
};
/** The words each description names first, before any meaning is split off. */
const SQ_RAW = new Map<string, Set<string>>();
for (const w of words) if (!w.unverified) SQ_RAW.set(w.word, new Set(sqItems(sqSplit(w.description?.text ?? "").main, w.word)));
/** Two named words belong to one meaning if one names the other or both name the same word. */
const sqNear = (x: string, y: string) => {
  const a = SQ_RAW.get(x), b = SQ_RAW.get(y);
  if (a?.has(y) || b?.has(x)) return true;
  if (a && b) for (const t of a) if (b.has(t)) return true;
  return false;
};
for (const w of words) {
  if (w.unverified) continue;
  const text = w.description?.text ?? "";
  const defs = new Set<string>();
  const other = new Set<string>();
  for (const v of w.variantOf ?? []) if (byWord.has(v.word)) defs.add(v.word);
  for (const m of text.matchAll(/«([^»]+)»/g)) if (byWord.has(m[1]) && m[1] !== w.word && /e fjalës «/.test(text.slice(0, m.index! + 1))) defs.add(m[1]);
  const { main, rest } = sqSplit(text);
  // "Qeveris, sundoj, përshëndes" holds two meanings. The first named word sets the meaning. A later word that has
  // its own description and is linked to that group by nothing (it doesn't name them, they don't name it, they name
  // no word in common) is another meaning and moves to "other".
  const items = sqItems(main, w.word);
  const group = new Set<string>(items.slice(0, 1));
  for (let grew = true; grew; ) {
    grew = false;
    for (const x of items) if (!group.has(x) && [...group].some((g) => sqNear(g, x))) { group.add(x); grew = true; }
  }
  const known = (x: string) => (SQ_RAW.get(x)?.size ?? 0) > 0;
  for (const x of items) {
    if (group.has(x) || defs.has(x) || !known(x) || !known(items[0])) defs.add(x);
    else other.add(x);
  }
  for (const x of sqItems(rest, w.word)) if (!defs.has(x)) other.add(x);
  SQ_DEFS.set(w.word, defs);
  SQ_OTHER.set(w.word, other);
  for (const d of defs) (SQ_DEFINED_BY.get(d) ?? SQ_DEFINED_BY.set(d, new Set()).get(d)!).add(w.word);
}
/** One word names the other, or both name the same word. */
function sqLinked(a: string, b: string): boolean {
  if (a === b) return false;
  const da = SQ_DEFS.get(a), db = SQ_DEFS.get(b);
  if (!da || !db) return false;
  if (da.has(b) || db.has(a)) return true;
  for (const x of da) if (db.has(x)) return true;
  return false;
}
/** The words that share this word's Albanian meaning: the words it names, the words that name it, and their kin. */
function sqNeighbours(word: string): string[] {
  const cand = new Set<string>([...(SQ_DEFS.get(word) ?? []), ...(SQ_DEFINED_BY.get(word) ?? [])]);
  for (const d of SQ_DEFS.get(word) ?? []) for (const y of SQ_DEFINED_BY.get(d) ?? []) cand.add(y);
  cand.delete(word);
  const standardFirst = (x: string) => (byWord.get(x)?.variantOf?.length || byWord.get(x)?.dialectOnly?.length ? 1 : 0);
  return [...cand].filter((y) => sqLinked(word, y)).sort((a, b) => standardFirst(a) - standardFirst(b) || (byWord.get(b)?.frequency ?? 0) - (byWord.get(a)?.frequency ?? 0));
}
/** How many of the given words name x as their meaning: the forms of a family point to its main word (bithë, bith → bythë). */
const sqVotes = (x: string, among: string[]) => among.filter((m) => m !== x && SQ_DEFS.get(m)?.has(x)).length;

const FUNCTION_POS = new Set(["conj", "prep", "pron", "particle", "article", "det", "postp"]);
/** Conjunctions, prepositions, pronouns, particles: by the description ("Lidhëz …", "Fjalë me shumë përdorime …") or by word class. */
function isFunctionWord(x: Word): boolean {
  const fn = /^(Lidhëz|Parafjalë|Pjesëz|Nyje|Përemër|Fjalë me shumë përdorime)/;
  if (fn.test(x.description?.text ?? "") || fn.test(sqBody(x))) return true;
  const ps = x.entries.map((e) => e.pos).filter((p) => p !== "other");
  // a form of a grammar word is one too: çer is "Trajtë tjetër e fjalës «çfarë»", -o of «o»
  const formOf = (x.description?.text ?? "").match(/^(?:Formë|Trajtë)[^«.]*«([^»]+)»/)?.[1];
  if (formOf && GRAMMAR_WORDS.has(formOf)) return true;
  return GRAMMAR_WORDS.has(x.word) || (ps.length > 0 && ps.every((p) => FUNCTION_POS.has(p)));
}
/** Grammar words whose descriptions now say what they do in plain words ("Bashkon dy fjalë…") instead of "Lidhëz…",
 *  so the label test above no longer sees them. para and mu are left out on purpose: para "të hollat" links with money words, mu with pikërisht. */
const GRAMMAR_WORDS = new Set("në dhe nga për me që duke se te edhe do pas ose prej mbi deri pa apo kundër nën ja ndonëse a ngaqë përderisa përveçse u të e së ky siç nuk por tij cila cili ajo tyre kjo saj kush pasi këto ndërsa ynë nëse mos sepse im as juaj megjithatë çfarë kurse le këta megjithëse yt dot jonë meqenëse meqë vallë i o".split(" "));

type SameMeaning = { word: string; how: "listed" | "same" | "also" | "other" };
function sameMeaning(w: Word): SameMeaning[] {
  const skip = new Set([w.word, ...(w.dialects ?? []).map((d) => d.form), ...(w.variantOf ?? []).map((v) => v.word)]);
  const out = new Map<string, SameMeaning["how"]>();
  const pos = new Set<string>(w.entries.map((e) => e.pos).filter((p) => p !== "other"));
  // same word class only: punë (noun, work) is not punoj (verb, to work); "other" = unknown
  const samePos = (x: Word) => !pos.size || x.entries.some((e) => pos.has(e.pos)); // unknown word class never matches
  // function words (në, të, dhe, se, afër) share English like "at", "that", "near" with many unrelated words:
  // they never join a content word (tokë is not dhe, ndjerë is not afër), and join each other only when
  // the Albanian description names the other word (pranë: «Afër»)
  const fw = isFunctionWord(w);
  const add = (x: string, how: SameMeaning["how"]) => {
    const other = byWord.get(x);
    if (!other || skip.has(x) || out.has(x) || !samePos(other) || notSame.has(`${w.word}|${x}`)) return;
    if (fw !== isFunctionWord(other)) return;
    if (fw && !sqLinked(w.word, x)) return;
    out.set(x, how);
  };
  const common = (a: string, b: string) => (byWord.get(b)?.frequency ?? 0) - (byWord.get(a)?.frequency ?? 0);
  const from = (keys: string[] | undefined, index: Map<string, string[]>, how: SameMeaning["how"], limit = TOO_GENERAL, take = 99) => {
    for (const k of keys ?? []) {
      const list = index.get(k) ?? [];
      if (list.length <= limit) [...list].sort(common).filter((x) => sameSense(w.word, x, k)).slice(0, take).forEach((x) => add(x, how));
    }
  };
  // a listed synonym that shares no English meaning with the word holds for one minor sense only
  // (yll "star" lists kampion for a star player): shown under its other meanings, never as the same meaning
  const myKeys = allKeys.get(w.word);
  // a listed synonym must also agree in Albanian when both words are described (sqMeaning: the words of the descriptions)
  const sqOk = (s: string) => sqLinked(w.word, s) || !sqMeaning(w.word) || !sqMeaning(s) || [...sqMeaning(w.word)!].some((x) => sqMeaning(s)!.has(x));
  for (const s of listedSynonyms.get(w.word) ?? []) {
    const theirs = allKeys.get(s);
    // the Albanian says they are one meaning (bythë: «Prapanicë») even when the English differs (ass, buttocks)
    add(s, editorSame.has(`${w.word}|${s}`) || sqLinked(w.word, s) || ((!myKeys?.size || !theirs?.size || [...theirs].some((k) => myKeys.has(k))) && sqOk(s)) ? "listed" : "other");
  }
  const mine = new Set(primaryKeys.get(w.word) ?? []);
  for (const s of reverseSynonyms.get(w.word) ?? [])
    if ([...(primaryKeys.get(s) ?? []), ...(secondaryKeys.get(s) ?? [])].some((k) => mine.has(k)) && sqOk(s)) add(s, "listed");
  if (SQ_DEFS.get(w.word)?.size) {
    // the Albanian meaning decides: the words the description names, the words that name this one, and their kin
    for (const x of sqNeighbours(w.word)) add(x, "same");
    for (const x of SQ_OTHER.get(w.word) ?? []) add(x, "other"); // after "edhe": its other meanings
  } else {
    // no Albanian description to go by: the English meaning, checked against the other word's Albanian (sameSense)
    from(primaryKeys.get(w.word), byPrimary, "same");
    from(secondaryKeys.get(w.word), byPrimary, "other", 6, 2);
  }
  const all = [...out].map(([word, how]) => ({ word, how }));
  return [...all.filter((x) => x.how !== "other").slice(0, 12), ...all.filter((x) => x.how === "other").slice(0, 4)];
}

const url = (p: string) => `${BASE}${p}`;
/** Full address of a page, for search engines and link previews ("" when SITE_URL is not set). */
const absolute = (p: string) => (SITE_URL ? SITE_URL + url(p) : "");
/**
 * Files from public/, linked WITHOUT a content version: a version in the link (style.css?v=…) changed all ~36,000
 * pages whenever the CSS or script changed, and each deploy then re-uploaded every page, which used up the free R2
 * uploads in October 2026. Unversioned, the files are kept an hour by browsers and Cloudflare's cache is emptied on
 * every deploy, so a change reaches visitors within the hour and uploads only the changed file.
 */
const asset = (file: string) => url(`/${file}`);
/** Structured data for search engines (schema.org); "<" is escaped so the JSON cannot close the script tag. */
const jsonLd = (data: object) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c")}</script>`;
const SITE_NAME = "FjaloriShqip";
/** Dialects in display order, with their page address and where they are spoken. */
const DIALECT_ORDER: Dialect[] = DIALECTS;
const DIALECT_INFO: Record<Dialect, { slug: string; sq: string; en: string; whereSq: string; whereEn: string }> = {
  gheg: { slug: "gegerisht", sq: "Gegërisht", en: "Gheg", whereSq: "Shqipëria e Veriut, Kosova, Maqedonia e Veriut, Mali i Zi", whereEn: "The north: northern Albania, Kosovo, North Macedonia, Montenegro" },
  tosk: { slug: "toskerisht", sq: "Toskërisht", en: "Tosk", whereSq: "Jugu i Shqipërisë", whereEn: "Southern Albania" },
  arberesh: { slug: "arberisht", sq: "Arbërisht", en: "Arbëresh", whereSq: "Arbëreshët e Italisë", whereEn: "The Arbëresh of Italy" },
  arvanitika: { slug: "arvanitisht", sq: "Arvanitisht", en: "Arvanitika", whereSq: "Arvanitët e Greqisë", whereEn: "The Arvanites of Greece" },
};
const dialectUrl = (d: Dialect) => url(`/dialekt/${DIALECT_INFO[d].slug}/`);
const REPO_URL = "https://github.com/EndritRushiti/FjaloriShqip";
/**
 * The author's PayPal.me page for the "support" button on /rreth/ (a plain link: no PayPal script on the site,
 * and no email address is published). Empty: the button is not shown.
 */
const SUPPORT_URL = "https://paypal.me/endritrushiti";
/** Cut a description to about the length search engines show, at a word boundary. */
const metaText = (s: string, max = 158) => (s.length <= max ? s : `${s.slice(0, s.lastIndexOf(" ", max - 1))}…`);
export const slug = (w: string) => w.replace(/ /g, "_");
const wordUrl = (w: string) => url(`/fjala/${encodeURIComponent(slug(w))}/`);
const letterUrl = (l: string) => url(`/shkronja/${encodeURIComponent(l)}/`);
const num = (n: number) => n.toLocaleString("de-DE");
/** Numbers in English text: 24,537 */
const numEn = (n: number) => n.toLocaleString("en-US");

/**
 * How the pages read, whatever the data and the code write:
 * - quotation marks are "…", not «…» (the descriptions and the code use «» to mark a word, and keep doing so: the
 *   main word of a form is read from «…»). In the text and the attributes they become &quot;, inside a <script>
 *   (the structured data) \", so the JSON stays valid.
 * - no ";" in the text: "a; b" becomes "a. B". Scripts, styles, code examples (<pre>, <code>) and entities such
 *   as &amp; are left as they are.
 */
export function tidyPage(html: string): string {
  return html
    .split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<pre\b[\s\S]*?<\/pre>|<code\b[\s\S]*?<\/code>|<[^>]+>)/)
    .map((part, i) => {
      if (i % 2) return part.startsWith("<script") ? part.replace(/[«»]/g, '\\"') : part.replace(/[«»]/g, "&quot;");
      return part
        .replace(/[«»]/g, "&quot;")
        .replace(/(?<!&#?[a-z0-9]+)\s*;\s+(\S)/gi, (_, c: string) => `. ${c.toUpperCase()}`)
        .replace(/(?<!&#?[a-z0-9]+)\s*;\s*$/gi, ".")
        .replace(/\.\. /g, ". ");
    })
    .join("");
}
function write(rel: string, content: string): void {
  const file = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, rel.endsWith(".html") ? tidyPage(content) : content);
}

// ── layout ───────────────────────────────────────────────────────────────────
const NAV: [string, string, Parameters<typeof t>[0]][] = [
  ["browse", "/shkronja/a/", "browse"],
  ["api", "/api/", "api"],
  ["sources", "/burimet/", "sources"],
  ["suggest", "/sugjero/", "suggest"],
  ["about", "/rreth/", "about"],
];

function layout(opts: {
  title: string;
  description: string;
  body: string;
  active?: string;
  canonical?: string;
  headerSearch?: boolean;
  /** "article" for word pages, "website" otherwise (Open Graph). */
  ogType?: string;
  /** schema.org objects for search engines. */
  structured?: object[];
  /** keep this page out of search results (search results page, 404) */
  noindex?: boolean;
}): string {
  const headerSearch = opts.headerSearch ?? true;
  const canonical = opts.canonical ? absolute(opts.canonical) : "";
  const image = absolute("/og.png");
  return `<!doctype html>
<html lang="sq">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(opts.title)}</title>
<meta name="description" content="${h(opts.description)}">
<meta name="theme-color" content="#c8102e">
${NOINDEX || opts.noindex ? `<meta name="robots" content="noindex, follow">` : `<meta name="robots" content="index, follow, max-image-preview:large">`}
${canonical ? `<link rel="canonical" href="${h(canonical)}">` : ""}
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:type" content="${opts.ogType ?? "website"}">
<meta property="og:locale" content="sq_AL">
<meta property="og:title" content="${h(opts.title)}">
<meta property="og:description" content="${h(opts.description)}">
${canonical ? `<meta property="og:url" content="${h(canonical)}">` : ""}
${image ? `<meta property="og:image" content="${h(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="FjaloriShqip — Fjalori shqip me të gjitha dialektet">` : ""}
<meta name="twitter:card" content="summary_large_image">
<!-- search engines take the site icon from a fixed address (Google: a multiple of 48px, stable URL) -->
<link rel="icon" href="${url("/favicon.ico")}" sizes="48x48">
<link rel="icon" href="${url("/icon-512.png")}" type="image/png" sizes="512x512">
<link rel="icon" href="${asset("favicon.svg")}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${asset("icon-512.png")}">
<link rel="manifest" href="${url("/site.webmanifest")}">
<link rel="stylesheet" href="${asset("style.css")}">
<script>${HEAD_SCRIPT}</script>
${(opts.structured ?? []).map(jsonLd).join("\n")}
</head>
<body data-base="${h(BASE)}">
<a class="skip-link" href="#main">${bi("Kalo te përmbajtja", "Skip to content")}</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="logo" href="${url("/")}" aria-label="FjaloriShqip"><span class="logo-mark" aria-hidden="true">F</span><span class="logo-text">Fjalori<b>Shqip</b></span></a>
    ${headerSearch ? `<div class="header-search">${searchBox({ size: "small" })}</div>` : `<div class="header-spacer"></div>`}
    <nav class="main-nav" id="main-nav" aria-label="${h("Menyja")}">
      ${NAV.map(([k, href, key]) => `<a href="${url(href)}"${opts.active === k ? ' aria-current="page"' : ""}>${t(key)}</a>`).join("")}
    </nav>
    <div class="header-actions">
      <div class="lang-switch" role="group" aria-label="Gjuha / Language">
        <button type="button" data-lang="sq" title="Shqip">SQ</button><button type="button" data-lang="en" title="English">EN</button>
      </div>
      <button type="button" class="icon-btn theme-toggle" aria-label="${h("Ndrysho temën / Toggle theme")}"><span class="when-light">${icon.moon(18)}</span><span class="when-dark">${icon.sun(18)}</span></button>
      <button type="button" class="icon-btn menu-toggle" aria-controls="main-nav" aria-expanded="false" aria-label="Menu">${icon.menu(20)}</button>
    </div>
  </div>
</header>
<main id="main" class="wrap" tabindex="-1">${opts.body}</main>
<footer class="site-footer">
  <div class="wrap footer-grid">
    <div class="footer-brand">
      <a class="logo" href="${url("/")}"><span class="logo-mark" aria-hidden="true">F</span><span class="logo-text">Fjalori<b>Shqip</b></span></a>
      <p>${t("tagline")}. ${bi("Falas dhe pa llogari.", "Free and without accounts.")}</p>
    </div>
    <div>
      <h2>${bi("Fjalori", "Dictionary")}</h2>
      <ul>
        <li><a href="${url("/")}">${t("home")}</a></li>
        <li><a href="${url("/shkronja/a/")}">${bi("Shfleto sipas shkronjës", "Browse by letter")}</a></li>
        <li><a href="#" class="random-word">${t("randomWord")}</a></li>
        <li><a href="${url("/sugjero/")}">${t("suggest")}</a></li>
      </ul>
    </div>
    <div>
      <h2>${bi("Zhvilluesit", "Developers")}</h2>
      <ul>
        <li><a href="${url("/api/")}">API</a></li>
      </ul>
    </div>
    <div>
      <h2>${bi("Projekti", "Project")}</h2>
      <ul>
        <li><a href="${url("/burimet/")}">${bi("Burimet dhe licencat", "Sources and licences")}</a></li>
        <li><a href="${url("/rreth/")}">${t("about")}</a></li>
        <li><a href="${url("/rreth/")}#privatesia">${bi("Privatësia", "Privacy")}</a></li>
      </ul>
    </div>
  </div>
  <div class="wrap footer-bottom">
    <p>© ${new Date().getFullYear()} Endrit Rushiti · ${bi("Fjalori shqip me të gjitha dialektet", "The Albanian dictionary of every dialect")} · <a href="${url("/burimet/")}">${bi("Të dhënat", "Data")} CC BY-SA 4.0 · ${bi("Kodi", "Code")} AGPL-3.0</a></p>
  </div>
</footer>
<script src="${asset("app.js")}" defer></script>
</body>
</html>`;
}

const TRY_WORDS = ["punoj", "zemër", "nënë", "shtëpi", "dashuri", "mal", "flas"];

function searchBox(opts: { size: "small" | "big"; chips?: boolean } = { size: "big" }): string {
  const big = opts.size === "big";
  const chips = opts.chips
    ? `<p class="try">${bi("Provoni:", "Try:")} ${TRY_WORDS.filter((w) => byWord.has(w))
        .map((w) => `<a class="chip" href="${wordUrl(w)}">${h(w)}</a>`)
        .join("")}</p>`
    : "";
  return `<form class="search search-${opts.size}" role="search" action="${url("/kerko/")}">
  <div class="search-field">
    <span class="search-icon">${icon.search(big ? 22 : 18)}</span>
    <input type="search" name="q" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Kërko / Search" aria-autocomplete="list" placeholder="${h("Kërko një fjalë…")}" data-placeholder-en="${h("Search a word…")}" data-placeholder-short="${h("Kërko një fjalë…")}" data-placeholder-short-en="${h("Search a word…")}" data-placeholder-tiny="${h("Kërko një fjalë…")}" data-placeholder-tiny-en="${h("Search a word…")}">
    <span class="letter-keys" aria-label="${h("Shkronja shqipe")}"><button type="button" class="key" data-insert="ë" tabindex="-1">ë</button><button type="button" class="key" data-insert="ç" tabindex="-1">ç</button></span>
    ${big ? `<button type="submit" class="search-submit">${bi("Kërko", "Search")}</button>` : `<kbd class="slash-hint" title="${h("Shtypni / për të kërkuar")}">/</kbd>`}
  </div>
  <ul class="suggestions" role="listbox" hidden></ul>
</form>${chips}`;
}

function breadcrumbs(items: [string, string | null][]): string {
  return `<nav class="breadcrumbs" aria-label="${h("Rruga")}"><ol>${items
    .map(([label, href]) => (href ? `<li><a href="${href}">${label}</a></li>` : `<li aria-current="page">${label}</li>`))
    .join("")}</ol></nav>`;
}

function pageHead(title: string, lead?: string, kicker?: string): string {
  return `<header class="page-head">${kicker ? `<p class="kicker">${kicker}</p>` : ""}<h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}</header>`;
}

// ── word pages ───────────────────────────────────────────────────────────────
function senseHtml(s: Sense): string {
  const shownTags = (s.tags ?? []).filter((x) => !HIDDEN_TAGS.has(x) && !/^(feminine|masculine|neuter)$/.test(x)); // gender is shown once above the meanings
  const tags = shownTags.length ? `<span class="tags">${shownTags.map((x) => `<span class="tag">${TAG_SQ[x] ? bi(TAG_SQ[x], x) : h(x)}</span>`).join("")}</span>` : "";
  const label = s.lang === "en" ? `<span class="lang-badge" title="English">EN</span>` : `<span class="lang-badge sq" title="Shqip">SQ</span>`;
  const ex = s.examples?.length
    ? `<ul class="examples">${s.examples.map((e) => `<li><span class="ex-sq" lang="sq">${h(e.text)}</span>${e.english ? `<span class="ex-en">${h(e.english)}</span>` : ""}</li>`).join("")}</ul>`
    : "";
  if (s.source === "auto") {
    // approximate meaning: show it as such and link the words it is built from
    const gloss = h(s.gloss).replace(/“([^”]+)”/g, (_, x: string) => (byWord.has(x) ? `“<a href="${wordUrl(x)}" lang="sq">${x}</a>”` : `“${x}”`));
    const badge = `<span class="approx" title="${h("Kuptim i përafërt, i nxjerrë automatikisht nga fjalë të tjera të fjalorit / Approximate meaning, worked out automatically from other words")}">≈ ${bi("i përafërt", "approximate")}</span>`;
    return `<li class="sense-approx"><div class="sense-line">${label}${badge}<span class="gloss">${gloss}</span></div></li>`;
  }
  return `<li><div class="sense-line">${label}${tags}<span class="gloss">${h(s.gloss)}</span></div>${ex}</li>`;
}

const genderLabel = (g: Entry["gender"]) => (g === "m" ? bi("mashkullore", "masculine") : g === "f" ? bi("femërore", "feminine") : bi("asnjanëse", "neuter"));

function entryHtml(e: Entry): string {
  const senses = e.senses.length ? `<ol class="senses">${e.senses.map(senseHtml).join("")}</ol>` : `<p class="muted">${t("noMeaningYet")}</p>`;
  const forms = formsHtml(e);
  return `<section class="entry card">
  <header class="entry-head">
    ${e.pos === "other" ? "" : `<span class="pos-pill">${bi(POS_SQ[e.pos], POS_EN[e.pos])}</span>`}
    ${e.gender ? `<span class="gender">${genderLabel(e.gender)}</span>` : ""}
    ${e.ipa?.length ? `<span class="ipa" title="${h("IPA")}">${e.ipa.map(h).join(" · ")}</span>` : ""}
  </header>
  <h2 class="sub">${e.senses.length && e.senses.every((s) => s.lang === "en") ? bi("Përkthimi në anglisht", "Meanings") : t("meanings")}</h2>
  ${senses}
  ${forms ? `<h2 class="sub">${e.pos === "verb" ? bi("Zgjedhimi", "Conjugation") : e.pos === "noun" ? bi("Lakimi", "Declension") : t("inflection")}</h2>${forms}` : ""}
</section>`;
}


/** Licence of one word's data: words found only in the Hunspell list keep its GPL licence. */
const wordLicence = (w: Word) => (w.sources.includes("hunspell-sq") ? "GPL-2.0-or-later" : "CC BY-SA 4.0");

/** How common a word is, from its Wikipedia count (word + forms). */
function usage(n = 0): { level: number; sq: string; en: string } {
  if (n >= 1000) return { level: 4, sq: "Shumë e zakonshme", en: "Very common" };
  if (n >= 100) return { level: 3, sq: "E zakonshme", en: "Common" };
  if (n >= 10) return { level: 2, sq: "E përdorur", en: "In use" };
  if (n >= 1) return { level: 1, sq: "E rrallë", en: "Rare" };
  return { level: 0, sq: "Shumë e rrallë", en: "Very rare" };
}

function usageHtml(n?: number): string {
  const u = usage(n);
  return `<span class="usage" title="${h(`Wikipedia: ${num(n ?? 0)}`)}"><span class="usage-bars" aria-hidden="true">${[1, 2, 3, 4].map((i) => `<i${i <= u.level ? ' class="on"' : ""}></i>`).join("")}</span>${bi(u.sq, u.en)}</span>`;
}


/** English line under the word: the first meaning; in English mode up to three different meanings. */
function enSummary(w: Word, first: string): string {
  const clean = (g: string) => g.replace(/[“”]/g, "");
  const more = [...new Set(w.entries.flatMap((e) => e.senses).filter((s) => s.lang === "en" && s.source !== "auto").map((s) => clean(s.gloss)))].slice(0, 3);
  const all = more.length > 1 ? more.join(", ") : clean(first);
  return all === clean(first) ? h(all) : `<span data-ui="sq">${h(clean(first))}</span><span data-ui="en">${h(all)}</span>`;
}

// Headwords that are also an inflected form of a more common word (arti: Bosnian pine, but mostly "the art").
// Forms an editor linked by hand (korrigjime/forma.txt: bë → bëhem) have no grammar tags but count too.
const formOfMap = new Map<string, { word: string; tags: string[]; editor: boolean }[]>();
for (const x of words) {
  // the most specific description of the form (definite, nominative, singular)
  const best = new Map<string, string[]>();
  const byEditor = new Set<string>();
  for (const e of x.entries)
    for (const f of e.forms ?? []) {
      if (f.form === x.word || !byWord.has(f.form)) continue;
      if (f.tags.includes("editor")) byEditor.add(f.form);
      const tags = f.tags.filter((tag) => FORM_TAG_SQ[tag]);
      if (tags.length > (best.get(f.form)?.length ?? -1)) best.set(f.form, tags);
    }
  for (const [form, tags] of best) formOfMap.set(form, [...(formOfMap.get(form) ?? []), { word: x.word, tags, editor: byEditor.has(form) }]);
}
function formOf(w: Word): { word: string; tags: string[]; editor: boolean }[] {
  const near = new Set([...(w.variantOf ?? []).map((v) => v.word), ...(w.dialects ?? []).map((d) => d.form)]);
  return (formOfMap.get(w.word) ?? [])
    .filter((x) => !near.has(x.word) && (byWord.get(x.word)?.frequency ?? 0) > (w.frequency ?? 0) && (x.tags.length || x.editor))
    .sort((a, b) => (byWord.get(b.word)?.frequency ?? 0) - (byWord.get(a.word)?.frequency ?? 0))
    .slice(0, 2);
}

// Multi-word entries and the words they are made of: dhembje koke → dhembje + koke (a form of kokë).
// Small linking words (e, i, të, me…) are shown but not linked.
const LINKERS = new Set(["e", "i", "të", "së", "u", "a", "me", "në", "për", "nga", "se", "një", "por", "dhe", "kur", "pa", "si", "qysh"]);
const formOwner = new Map<string, string>();
for (const x of words)
  for (const e of x.entries)
    for (const f of e.forms ?? []) {
      if (f.form.includes(" ") || f.form === x.word) continue;
      const cur = formOwner.get(f.form);
      if (!cur || (byWord.get(cur)?.frequency ?? 0) < (x.frequency ?? 0)) formOwner.set(f.form, x.word);
    }
function partsOf(w: Word): { token: string; main?: string }[] {
  if (!w.word.includes(" ")) return [];
  return w.word.split(" ").map((token) => {
    const t = token.toLowerCase().replace(/^s'/, "");
    if (LINKERS.has(t)) return { token };
    if (byWord.has(t)) return { token, main: t };
    const owner = formOwner.get(t);
    return owner ? { token, main: owner } : { token };
  });
}
const expressionsWith = new Map<string, string[]>();
for (const x of words)
  for (const p of partsOf(x))
    if (p.main && p.main !== x.word) {
      const list = expressionsWith.get(p.main) ?? [];
      if (!list.includes(x.word)) list.push(x.word);
      expressionsWith.set(p.main, list);
    }

/** "Përbëhet nga": the words of a multi-word entry, each linked to its page. */
function partsNote(w: Word): string {
  const parts = partsOf(w);
  if (!parts.some((p) => p.main)) return "";
  const html = parts
    .map((p) => {
      if (!p.main) return `<span class="muted">${h(p.token)}</span>`;
      const same = p.main === p.token.toLowerCase().replace(/^s'/, "");
      return `<a href="${wordUrl(p.main)}" lang="sq">${h(p.token)}</a>${same ? "" : ` <small class="muted">(${bi("nga", "from")} <a href="${wordUrl(p.main)}" lang="sq">${h(p.main)}</a>)</small>`}`;
    })
    .join(" + ");
  return `<p class="variant-note parts-note">${bi("Përbëhet nga fjalët", "Made up of")} ${html}</p>`;
}

/** Expressions, terms and proverbs that use this word (çaj → çaj i gjelbër, çaj mali…). */
function expressionsCard(w: Word): string {
  const list = (expressionsWith.get(w.word) ?? []).map((x) => byWord.get(x)!).filter(Boolean);
  if (!list.length) return "";
  list.sort((a, b) => (b.frequency ?? 0) - (a.frequency ?? 0) || compareSq(a.word, b.word));
  return `<section class="entry card"><h2 class="sub">${bi("Shprehje me këtë fjalë", "Expressions with this word")}</h2><ul class="expr-list">${list
    .slice(0, 16)
    .map((x) => {
      // one language at a time: the Albanian description on the Albanian site, the English meaning on the English one
      const sq = x.description ? short(x.description.text) : "";
      const en = shortGloss(x);
      const note = sq && en ? `<span class="muted small" data-ui="sq" lang="sq">${h(sq)}</span><span class="muted small" data-ui="en" lang="en">${h(en)}</span>` : sq || en ? `<span class="muted small">${h(sq || en)}</span>` : "";
      return `<li><a href="${wordUrl(x.word)}" lang="sq">${h(x.word)}</a> ${note}</li>`;
    })
    .join("")}</ul></section>`;
}

/**
 * The word family card and the map ("Familja e fjalës", "Ku thuhet") are not written into the word pages: they show
 * other words' forms, places and meanings, so one new dialect word changed the pages of all its relatives, and a
 * fix to them changed 31,000 pages (3 Dec 2026), each one a paid upload once the free million is used. They are
 * kept instead in LIDHJE_SHARDS shared files (dist/lidhje/0a3.json: word → the two cards' HTML), and public/app.js
 * puts them in the page. A change now uploads at most that many files, and a word page changes only when the word
 * itself changes. The file a word is in depends only on the word (scripts/lib/lidhje.ts), so the page's link never changes.
 */
const lidhje = new Map<string, Record<string, string>>();
/** The place in a word page where app.js puts the word family card and the map, kept for the shared file. */
/** The words each family card shows: the "Në dialekte" line at the top of the page leaves those out, so no form shows twice. */
const cardWords = new Map<string, Set<string>>();
/** Words whose family card has its own dialect rows: the line at the top is left out altogether, the card shows the dialects. */
const cardHasDialects = new Set<string>();
function relatedSlot(w: Word): string {
  const id = lidhjeShard(w.word);
  const family = sameMeaningCard(w);
  if (family.includes("dialect-dot")) cardHasDialects.add(w.word);
  cardWords.set(w.word, new Set([...family.matchAll(/<span class="w"[^>]*>([^<]+)<\/span>/g)].map((m) => m[1].replace(/&#39;/g, "'").replace(/&amp;/g, "&"))));
  const cards = `${family}${mapCard(w)}`.trim();
  if (cards) (lidhje.get(id) ?? lidhje.set(id, {}).get(id)!)[w.word] = tidyPage(cards);
  return `<div class="te-lidhura" data-lidhje="${url(`/lidhje/${id}.json`)}" data-fjala="${h(w.word)}"></div>`;
}
/** Writes the shared files of the word family cards and maps (relatedSlot), keys sorted so a rebuild is the same. */
function writeLidhje(): void {
  for (const [id, cards] of lidhje) {
    const sorted = Object.fromEntries(Object.keys(cards).sort().map((k) => [k, cards[k]]));
    write(`lidhje/${id}.json`, JSON.stringify(sorted));
  }
  console.log(`shared files of word families and maps: ${lidhje.size}`);
}

function wordPage(w: Word): string {
  const variant = (w.variantOf ?? [])
    .map((v) => {
      const kind = {
        gheg: bi("Formë gege", "Gheg form"),
        tosk: bi("Formë toske", "Tosk form"),
        arberesh: bi("Formë arbëreshe (Itali)", "Arbëresh form (Italy)"),
        arvanitika: bi("Formë arvanitase (Greqi)", "Arvanitika form (Greece)"),
        alternative: bi("Formë tjetër", "Alternative form"),
      }[v.kind];
      const target = byWord.has(v.word) ? `<a href="${wordUrl(v.word)}">${h(v.word)}</a>` : `<b>${h(v.word)}</b>`;
      // what it is in the standard language when that is a form of the word (biret: humbet, of humb),
      // where it is said, and which source gives it
      const std = v.kind !== "alternative" ? stdFormOf.get(`${w.word}|${v.kind}`) : undefined;
      const place = v.kind !== "alternative" ? placeOf.get(`${w.word}|${v.kind}`) : undefined;
      const extra = [
        std ? `${bi("në standard", "standard")} <b lang="sq">${h(std)}</b>` : "",
        place ? h(place) : "",
        `${bi("burimi", "source")} ${h(sourceShort(v.source))}`,
      ].filter(Boolean).join(" · ");
      return `<p class="variant-note"><span class="dialect-dot ${v.kind}"></span>${kind} ${bi("e fjalës", "of")} ${target} <span class="muted">· ${extra}</span></p>`;
    })
    .join("");
  // "also the definite form of art": most uses of this spelling are that word, not this one
  const alsoForm = formOf(w);
  const alsoNote = alsoForm
    .map((x) => {
      const tags = [...new Set(x.tags)].slice(0, 4);
      const sq = tags.map((tag) => FORM_TAG_SQ[tag]).join(", ");
      return `<p class="variant-note also-form">${bi("Edhe trajtë e fjalës", "Also a form of")} <a href="${wordUrl(x.word)}">${h(x.word)}</a>${tags.length ? ` <small>(${bi(sq, tags.join(", "))})</small>` : ""}</p>`;
    })
    .join("");
  const gheg = (w.dialects ?? []).filter((d) => d.dialect === "gheg");
  const tosk = (w.dialects ?? []).filter((d) => d.dialect === "tosk");
  const link = (f: string) => (byWord.has(f) ? `<a href="${wordUrl(f)}">${h(f)}</a>` : `<span>${h(f)}</span>`);
  const uniq = (list: { form: string }[]) => [...new Set(list.map((d) => d.form))];

  // meaning of the standard word, shown on a Gheg/Tosk form page without its own meaning
  const borrowed =
    !w.entries.length && w.variantOf?.length
      ? (() => {
          const std = byWord.get(w.variantOf[0].word);
          const s = std?.entries.flatMap((e) => e.senses).slice(0, 3) ?? [];
          return s.length
            ? `<section class="entry card"><h2 class="sub">${t("meanings")} (${bi("si", "as")} <a href="${wordUrl(std!.word)}">${h(std!.word)}</a>)</h2><ol class="senses">${s.map(senseHtml).join("")}</ol></section>`
            : "";
        })()
      : "";

  // English meaning; a dialect or variant form without its own borrows the main word's (shown in English mode first)
  const ownGloss = w.entries.flatMap((e) => e.senses).find((s) => s.lang === "en")?.gloss ?? "";
  const mainWord = ownGloss ? undefined : [...(w.variantOf ?? []).map((v) => v.word), w.description?.text.match(/^(?:Formë|Trajtë)[^«]*«([^»]+)»/)?.[1]].map((x) => (x ? byWord.get(x) : undefined)).find((x) => x?.entries.some((e) => e.senses.some((s) => s.lang === "en")));
  const mainGloss = mainWord?.entries.flatMap((e) => e.senses).find((s) => s.lang === "en")?.gloss ?? "";
  const firstGloss = ownGloss;
  const ipa = [...new Set(w.entries.flatMap((e) => e.ipa ?? []))];
  const pos = [...new Set(w.entries.map((e) => e.pos))].filter((p) => p !== "other"); // "other" = word class unknown
  const gender = w.entries.find((e) => e.gender)?.gender;
  const letter = firstLetter(w.word);
  const i = position.get(w.word) ?? 0;
  const prev = words[i - 1];
  const next = words[i + 1];
  const jsonHref = url(`/api/v1/fjala/${encodeURIComponent(slug(w.word))}.json`);

  const facts: [string, string][] = [];
  if (pos.length) facts.push([bi("Lloji", "Word class"), pos.map((p) => bi(POS_SQ[p], POS_EN[p])).join(", ")]);

  if (gender) facts.push([bi("Gjinia", "Gender"), genderLabel(gender)]);
  if (ipa.length) facts.push([t("pronunciation"), `<span class="ipa">${ipa.map(h).join(" · ")}</span>`]);
  // the count is mostly the other word's form, so it says nothing about this word
  const mostlyOther = alsoForm.some((x) => (byWord.get(x.word)?.frequency ?? 0) > 2 * (w.frequency ?? 0));
  if (!mostlyOther) facts.push([bi("Përdorimi", "Usage"), usageHtml(w.frequency)]);

  const approx = w.entries.some((e) => e.senses.some((x) => x.source === "auto"));
  // words without an Albanian description yet; the sources are named only on /burimet/
  const unverified = w.unverified && !w.description
    ? `<section class="card unverified">
      <h2>${icon.sparkle(18)} ${approx ? bi("Fjalë e re, me kuptim të përafërt", "New word, approximate meaning") : bi("Fjalë e re, ende pa kuptim", "New word, no meaning yet")}</h2>
      <p>${approx ? bi("Kuptimi më poshtë është i përafërt. Kuptimi i plotë do të shtohet më vonë.", "The meaning below is approximate. A full meaning will be added later.") : bi("Kuptimi do të shtohet më vonë.", "Its meaning will be added later.")}</p>
    </section>`
    : "";

  const related = relatedSlot(w); // first: it tells whether the family card shows the dialects
  const body = `
${breadcrumbs([[t("home"), url("/")], [`${t("letter")} ${h(letter.toUpperCase())}`, letterUrl(letter)], [h(w.word), null]])}
<div class="word-layout">
  <article class="word-main">
    <header class="word-hero">
      <div class="word-title">
        <h1 lang="sq">${h(w.word)}</h1>
        <button type="button" class="icon-btn copy-btn" data-copy="${h(w.word)}" aria-label="${h("Kopjo fjalën / Copy word")}" title="${h("Kopjo")}">${icon.copy(18)}<span class="copied">${icon.check(18)}</span></button>
      </div>
      <p class="word-sub">${pos.map((p) => `<span class="pos-pill">${bi(POS_SQ[p], POS_EN[p])}</span>`).join("")}${loanLabel(w)}${(w.dialectOnly ?? []).map((d) => `<span class="word-label dialect-label"><span class="dialect-dot ${d}"></span>${bi(`Fjalë ${({ arberesh: "arbëreshe", arvanitika: "arvanitase", gheg: "gege", tosk: "toske" } as Record<string, string>)[d]}`, `${({ arberesh: "Arbëresh", arvanitika: "Arvanitika", gheg: "Gheg", tosk: "Tosk" } as Record<string, string>)[d]} word`)}</span>`).join("")}${(w.labels ?? []).filter((l) => !(w.dialectOnly && /^(Arbëresh|Arvanitika)$/.test(l))).map((l) => `<span class="word-label">${bi(TAG_SQ[l] ?? l, l)}</span>`).join("")}${ipa.length ? `<span class="ipa">${h(ipa[0])}</span>` : ""}</p>
      ${albanianInstead(w)}
      <div class="word-meanings">
      ${w.description ? descHtml(w.description.text) : ""}${sourcesLine(w)}
      ${firstGloss ? `<p class="word-summary" lang="en"><span class="lang-badge">EN</span>${approx ? `<span class="approx">≈ ${bi("i përafërt", "approximate")}</span>` : ""} ${enSummary(w, firstGloss)}</p>` : mainWord ? `<p class="word-summary" lang="en"><span class="lang-badge">EN</span> ${h(mainGloss.replace(/[“”]/g, ""))} <span class="muted small">(${bi("si", "as")} <a href="${wordUrl(mainWord.word)}" lang="sq">${h(mainWord.word)}</a>)</span></p>` : `<p class="word-summary no-english" data-ui="en" lang="en"><span class="lang-badge">EN</span> <i>No English meaning yet — the Albanian description is below.</i></p>`}
      </div>
      ${dialectLine(w)}
      ${variant}${alsoNote}${partsNote(w)}
      ${reportBox(w)}
    </header>
    ${unverified}
    ${related}
    ${w.unverified && !approx ? "" : w.entries.filter((e) => !w.unverified || e.senses.length).map(entryHtml).join("")}
    ${borrowed}
    ${examplesCard(w)}
    ${expressionsCard(w)}
  </article>
  <aside class="word-side">
    ${facts.length ? `<section class="card side-card"><h2>${bi("Në shkurt", "At a glance")}</h2><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></section>` : ""}
    <section class="card side-card">
      <h2>${bi("Për zhvilluesit", "For developers")}</h2>
      <p class="muted small">${bi("Kjo fjalë si JSON, falas dhe pa çelës.", "This word as JSON, free and without a key.")}</p>
      <div class="code-line"><code>${h(`/api/v1/fjala/${slug(w.word)}.json`)}</code></div>
      <p><a class="btn btn-ghost btn-sm" href="${jsonHref}">${icon.code(16)} ${bi("Hap JSON", "Open JSON")}</a></p>
    </section>
    <nav class="card side-card neighbours" aria-label="${h("Fjalët fqinje")}">
      <h2>${bi("Në fjalor", "In the dictionary")}</h2>
      <div class="neighbour-links">
        ${prev ? `<a href="${wordUrl(prev.word)}" rel="prev">${icon.arrowLeft(16)}<span>${h(prev.word)}</span></a>` : "<span></span>"}
        ${next ? `<a href="${wordUrl(next.word)}" rel="next"><span>${h(next.word)}</span>${icon.arrowRight(16)}</a>` : "<span></span>"}
      </div>
      <a class="small" href="${letterUrl(letter)}">${bi("Të gjitha fjalët me", "All words starting with")} ${h(letter.toUpperCase())} →</a>
    </nav>
  </aside>
</div>`;
  // search result / link preview text: the Albanian description first, then the English meaning
  const metaDesc = metaText(
    [
      w.description ? `${w.word}: ${w.description.text.replace(/\.$/, "")}.` : `${w.word}${pos.length ? ` (${pos.map((p) => POS_SQ[p]).join(", ")})` : ""}.`,
      firstGloss ? `Anglisht: ${firstGloss}.` : "",
      dialectSentence(dialectForms(w)),
      "Kuptimi, format dhe sinonimet në FjaloriShqip, fjalori me të gjitha dialektet.",
    ]
      .filter(Boolean)
      .join(" "),
  );
  const pagePath = `/fjala/${encodeURIComponent(slug(w.word))}/`;
  // what people search: "moghë" (a dialect word: the standard word and the dialect), "mollë në arbërisht" (a standard word)
  const dv = w.variantOf?.[0];
  const titleForms = [...new Set(dialectForms(w).map((x) => x.form))].slice(0, 2);
  const title =
    dv && dv.kind !== "alternative" && byWord.has(dv.word) && !formOnly(w)
      ? `${w.word} — ${dv.word} në ${DIALECT_ADV[dv.kind][0]} | FjaloriShqip`
      : titleForms.length
        ? `${w.word} — kuptimi dhe në dialekte (${titleForms.join(", ")}) | FjaloriShqip`
        : `${w.word} — kuptimi | FjaloriShqip`;
  return layout({
    title,
    noindex: formOnly(w),
    description: metaDesc,
    body,
    canonical: pagePath,
    ogType: "article",
    structured: SITE_URL
      ? [
          {
            "@type": "DefinedTerm",
            name: w.word,
            inLanguage: "sq",
            ...(w.description || firstGloss ? { description: w.description?.text ?? firstGloss } : {}),
            url: absolute(pagePath),
            inDefinedTermSet: { "@type": "DefinedTermSet", name: SITE_NAME, url: absolute("/") },
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: SITE_NAME, item: absolute("/") },
              { "@type": "ListItem", position: 2, name: letter.toUpperCase(), item: absolute(`/shkronja/${encodeURIComponent(letter)}/`) },
              { "@type": "ListItem", position: 3, name: w.word, item: absolute(pagePath) },
            ],
          },
        ]
      : [],
  });
}

/**
 * "Raporto / Sugjero": a small popup on every word page. One tap on what is wrong sends it (public/app.js →
 * POST /raporto → the weekly list emailed to the author, src/worker/report.ts); a short box takes a suggestion.
 */
function reportBox(w: Word): string {
  const option = (kind: string, sq: string, en: string) => `<button type="button" class="report-opt" data-kind="${kind}">${bi(sq, en)}</button>`;
  return `<div class="report" data-word="${h(w.word)}">
  <button type="button" class="report-btn" aria-expanded="false">${icon.flag(16)} <span class="report-label">${bi("Si e thua ti?", "How do you say it?")}</span></button>
  <div class="report-pop" hidden>
    <div class="sithua"></div>
    <details class="report-more"><summary>${bi("Ka një gabim në këtë fjalë?", "Is there a mistake in this word?")}</summary>
    <div class="report-opts">
      ${option("kuptimi", "Kuptimi anglisht është i gabuar", "The English meaning is wrong")}
      ${option("pershkrimi", "Përshkrimi shqip është i gabuar", "The Albanian description is wrong")}
      ${option("lloji", "Lloji i fjalës është i gabuar", "The word class is wrong")}
      ${option("lidhje", "Fjalët e lidhura me të njëjtin kuptim janë gabim", "The linked words with the same meaning are wrong")}
      ${option("fyese", "Fjalë fyese a e papërshtatshme", "Offensive or inappropriate")}
    </div>
    <label class="report-suggest">${bi("Ose sugjeroni një përshkrim a kuptim më të mirë:", "Or suggest a better description or meaning:")}
      <textarea rows="2" maxlength="1000"></textarea></label>
    <button type="button" class="btn btn-primary btn-sm report-opt" data-kind="sugjerim">${bi("Dërgo sugjerimin", "Send suggestion")}</button>
    </details>
    <p class="report-note muted small">${bi("Pa llogari e pa email. Kur tre njerëz japin të njëjtën fjalë, ajo hyn në fjalor.", "No account, no email. When three people give the same word, it enters the dictionary.")}</p>
  </div>
</div>`;
}

/** Example sentences that use the word (Tatoeba; the source is named on /burimet/). */
function examplesCard(w: Word): string {
  if (!w.examples?.length) return "";
  return `<section class="entry card"><h2 class="sub">${bi("Shembuj përdorimi", "Example sentences")}</h2><ul class="examples">${w.examples
    .map((e) => `<li><span class="ex-sq" lang="sq">${h(e.text)}</span>${e.english ? `<span class="ex-en" data-ui="en" lang="en">${h(e.english)}</span>` : ""}</li>`)
    .join("")}</ul></section>`;
}

/** "Me të njëjtin kuptim": dialect forms and other words that mean the same thing. */
/** Small label "huazim · nga latinishtja" for borrowed words. */
function loanLabel(w: Word): string {
  if (!w.loan) return "";
  const from = w.loan.from === "international" ? bi("fjalë ndërkombëtare", "international word") : bi(`nga ${LANGUAGE_SQ[w.loan.from] ?? w.loan.from}`, `from ${w.loan.from}`);
  return `<span class="loan-label" title="${h("Fjalë e huazuar nga një gjuhë tjetër / Borrowed from another language")}">${bi("huazim", "borrowed")} · ${from}</span>`;
}

/** Albanian words with the same meaning as a borrowed word (abuzoj → shpërdoroj, keqpërdoroj). */
function albanianAlternatives(w: Word): string[] {
  if (!w.loan) return [];
  return sameMeaning(w)
    .filter((x) => (x.how === "listed" || x.how === "same") && !byWord.get(x.word)?.loan && !byWord.get(x.word)?.unverified)
    .map((x) => x.word)
    .slice(0, 6);
}

/** One line under the headword of a borrowed word, pointing to the Albanian words. */
function albanianInstead(w: Word): string {
  const alt = albanianAlternatives(w);
  if (!alt.length) return "";
  return `<p class="albanian-instead">${icon.sparkle(16)} ${bi("Në shqip mund të thuhet edhe:", "In Albanian you can also say:")} ${alt.map((x) => `<a href="${wordUrl(x)}" lang="sq">${h(x)}</a>`).join(", ")}</p>`;
}

// ── word family: the main standard word, other words with the same meaning, dialect forms ──
const DIALECT_LABEL: Record<string, Dialect> = { Gheg: "gheg", Tosk: "tosk", "Arbëresh": "arberesh", Arvanitika: "arvanitika" };
/** The dialects a word belongs to; empty for a standard word. */
function dialectsOf(x: Word): Dialect[] {
  const out = new Set<Dialect>(x.dialectOnly ?? []);
  for (const v of x.variantOf ?? []) if (v.kind !== "alternative") out.add(v.kind);
  for (const l of x.labels ?? []) if (DIALECT_LABEL[l]) out.add(DIALECT_LABEL[l]);
  const senses = x.entries.flatMap((e) => e.senses).filter((s) => s.lang === "en");
  for (const d of Object.keys(DIALECT_LABEL)) if (senses.length && senses.every((s) => s.tags?.includes(d))) out.add(DIALECT_LABEL[d]);
  return DIALECT_ORDER.filter((d) => out.has(d));
}
/** Words the editors chose as the main word of their family (korrigjime/kryesore.txt). */
const MAIN_WORDS = new Set(
  (fs.existsSync(path.join(ROOT, "korrigjime", "kryesore.txt")) ? fs.readFileSync(path.join(ROOT, "korrigjime", "kryesore.txt"), "utf8") : "")
    .split(/\r?\n/).map((l) => l.replace(/#.*/, "").trim()).filter(Boolean),
);
const isStandard = (x: Word) => !dialectsOf(x).length && !x.unverified;
/** Same main meaning or listed as a synonym (not words for a word's other meanings). */
const closeCache = new Map<string, string[]>();
const closeWords = (x: Word) => {
  let c = closeCache.get(x.word);
  if (!c) closeCache.set(x.word, (c = sameMeaning(x).filter((m) => m.how === "listed" || m.how === "same").map((m) => m.word)));
  return c;
};
/** b counts a as its own meaning too: konsideroj lists shoh ("e shoh si"), but shoh is not konsideroj, so shoh leads no konsideroj page. */
const mutual = (a: Word, b: Word) => a === b || closeWords(b).includes(a.word) || sqLinked(a.word, b.word);

interface Family { main: Word; others: string[]; dialects: Map<string, Dialect[]>; other: string[] }
/**
 * The family of a word: its main standard word (the most used), the other standard words with the same
 * meaning, and the dialect forms of all of them, so nënë, ëmë, mëmë, mami, nanë and nonë show the same family.
 */
function family(w: Word): Family | null {
  const std = w.variantOf?.length && w.variantOf[0].kind !== "alternative" ? byWord.get(w.variantOf[0].word) : undefined;
  const base = std ?? w;
  const near = [base.word, ...closeWords(base)].map((x) => byWord.get(x)!).filter(Boolean);
  // the main word: the most used standard word, its use shared out over its meanings
  // (shqipe is used mostly for the language, so shqiponjë is the main word for "eagle")
  const senseCount = (x: Word) => Math.max(1, x.entries.flatMap((e) => e.senses).filter((s) => s.lang === "en" && s.source !== "auto").length);
  // a word written without ë whose twin with ë exists (bute, butë): web texts that drop the ë count the other word,
  // so its count says little and it does not become the main word on its count (bute "barrel" over bythë)
  const score = (x: Word) => (x.frequency ?? 0) / senseCount(x) / (E_TWIN.has(x.word) ? 10 : 1);
  // the dialect forms of a family name their standard word (bithë, bith → bythë): the word they point to leads
  const forms = [...new Set(near.flatMap((x) => [...(SQ_DEFINED_BY.get(x.word) ?? [])]))].filter((f) => !isStandard(byWord.get(f) ?? w));
  const standard = near.filter((x) => isStandard(x) && mutual(base, x)).sort((a, b) => Number(MAIN_WORDS.has(b.word)) - Number(MAIN_WORDS.has(a.word)) || score(b) - score(a) || sqVotes(b.word, forms) - sqVotes(a.word, forms) || Number(!!a.loan) - Number(!!b.loan));
  // a native word is preferred to a loan only when it is at least a third as common: people say garë (10,379 uses),
  // and the less used konkurs (955) is no main word for it, even though garë came from Italian
  const top = standard[0];
  const native = standard.find((x) => !x.loan);
  const main = (top && MAIN_WORDS.has(top.word) ? top : native && (!top || score(native) * 3 >= score(top)) ? native : top) ?? base;
  // a word the editor says does not share this page's meaning stays out, even when the main word lists it
  // (on kompeticion, garë's konkurs and konkurrencë: korrigjime/jo-sinonime.txt)
  // (also its dialect forms: konkurenc, the Gheg konkurrencë, stays off the page of kompeticion)
  const stdOf = (x: string) => byWord.get(x)?.variantOf?.[0]?.word ?? x;
  const members = new Set<string>([main.word, ...closeWords(main), ...near.map((x) => x.word)].filter((x) => x === w.word || (!notSame.has(`${w.word}|${x}`) && !notSame.has(`${w.word}|${stdOf(x)}`))));
  const others: string[] = [];
  const dialects = new Map<string, Dialect[]>();
  const addDialect = (form: string, ds: Dialect[]) => dialects.set(form, [...new Set([...(dialects.get(form) ?? []), ...ds])]);
  for (const m of members) {
    const x = byWord.get(m);
    if (!x) continue;
    const ds = dialectsOf(x);
    if (ds.length) addDialect(m, ds);
    else if (m !== main.word) others.push(m);
    for (const d of x.dialects ?? []) addDialect(d.form, [d.dialect]);
  }
  others.sort((a, b) => (byWord.get(b)?.frequency ?? 0) - (byWord.get(a)?.frequency ?? 0));
  for (const o of [main.word, ...others]) dialects.delete(o);
  const other = sameMeaning(base).filter((m) => m.how === "other" && !members.has(m.word)).map((m) => m.word);
  if (!others.length && !dialects.size && main === w && !other.length) return null;
  return { main, others: others.slice(0, 14), dialects, other };
}

// ── words of the same root: adresë, adresoj, adresohem, adresim ──────────────
const firstMeaning = (x: string) => {
  const w = byWord.get(x);
  return w && !w.unverified ? w.entries.flatMap((e) => e.senses).find((s) => s.lang === "en" && s.source !== "auto")?.gloss : undefined;
};
/** The word a word is formed from: adresohem ← adresoj, adresim ← adresoj, akademik ← akademi. */
function formedFrom(w: string): string | undefined {
  // middle voice and participles of verbs: adresohem, adresuar ← adresoj; shkruhem ← shkruaj; fshihem ← fshij
  for (const [end, verb] of [["ohem", "oj"], ["ohet", "oj"], ["uar", "oj"], ["ehem", "ej"], ["yhem", "yej"], ["uhem", "uaj"], ["ihem", "ij"], ["hem", "j"]] as const)
    if (w.endsWith(end) && w.length - end.length >= 3 && byWord.has(w.slice(0, -end.length) + verb)) return w.slice(0, -end.length) + verb;
  // verbs and nouns formed from a noun or adjective: adresoj ← adresë, akademik ← akademi, punëtor ← punë
  // adverbs and act nouns: aktualisht ← aktual, punim ← punoj, larje ← laj, mësues ← mësoj
  for (const [end, bases] of [["isht", ["", "ë", "ëm"]], ["ësisht", ["ëm", "ë", ""]], ["im", ["oj", "ej", "ij", "yej"]], ["je", ["", "j"]], ["tje", ["j"]], ["ues", ["oj", "uaj"]], ["yes", ["ej", "yej"]], ["ueshëm", ["oj", "uaj"]]] as const) {
    if (!w.endsWith(end) || w.length - end.length < 3) continue;
    const stem = w.slice(0, -end.length);
    for (const b of bases) if (stem + b !== w && byWord.get(stem + b) && !byWord.get(stem + b)!.unverified) return stem + b;
  }
  // nouns from adjectives: bukuri ← bukur, mirësi ← mirë
  if (w.endsWith("i") && w.length >= 6) {
    const adj = byWord.get(w.slice(0, -1));
    if (adj && !adj.unverified && adj.entries.some((e) => e.pos === "adj")) return adj.word;
  }
  for (const [end, bases] of [["oj", ["", "ë", "e", "i"]], ["ëzoj", ["ë", ""]], ["ik", ["", "ë", "i"]], ["ist", ["", "ë", "i"]], ["izëm", ["", "ë", "i"]], ["tor", ["", "ë"]], ["tar", ["", "ë"]], ["ësi", ["ë", ""]], ["shëm", ["", "ë"]]] as const) {
    if (!w.endsWith(end) || w.length - end.length < 3) continue;
    const stem = w.slice(0, -end.length);
    for (const b of bases) if (stem + b !== w && byWord.has(stem + b) && !byWord.get(stem + b)!.unverified) return stem + b;
  }
  const d = deriveMeaning(w, firstMeaning, new Set());
  if (!d || d.rule === "compound" || d.rule === "international" || !byWord.has(d.base) || d.base === w) return undefined;
  return d.base;
}
const parentOf = new Map<string, string>();
// only words that still share the meaning: aspirator ("vacuum cleaner") is not in the family of aspiroj ("aim")
const ROOT_DEBUG: string[] = [];
for (const w of words) if (!w.unverified) {
  const p = formedFrom(w.word);
  if (!p) continue;
  if (relatedMeaning(w, byWord.get(p)!)) parentOf.set(w.word, p);
  else if (process.env.ROOT_DEBUG) ROOT_DEBUG.push(`${w.word} ← ${p}`);
}
// FAMILY_DEBUG=file.json: write every word's family (main word and same-meaning words) and stop, for checking links quickly
if (process.env.FAMILY_DEBUG) {
  const out: Record<string, string[]> = {};
  for (const w of words) if (!w.unverified) { const f = family(w); if (f) out[w.word] = [f.main.word, ...f.others]; }
  for (const x of (process.env.SAME_DEBUG ?? "").split(",").filter(Boolean)) {
    const w = byWord.get(x);
    if (w) console.log(x, JSON.stringify({ same: sameMeaning(w), defs: [...(SQ_DEFS.get(x) ?? [])], sq: [...(sqMeaning(x) ?? [])], prim: primaryKeys.get(x), listed: listedSynonyms.get(x), rev: reverseSynonyms.get(x) }));
  }
  fs.writeFileSync(process.env.FAMILY_DEBUG, JSON.stringify(out));
  process.exit(0);
}
if (process.env.ROOT_DEBUG) { fs.writeFileSync(process.env.ROOT_DEBUG, [String(parentOf.size), ...[...parentOf].map((x) => x.join(" ← ")), "---CUT", ...ROOT_DEBUG].join("\n")); process.exit(0); }
const rootWord = (w: string) => { let r = w; for (let i = 0; i < 4 && parentOf.has(r); i++) r = parentOf.get(r)!; return r; };
const byRoot = new Map<string, string[]>();
for (const w of words) if (!w.unverified) push(byRoot, rootWord(w.word), w.word);
/** Words formed from the same root, the most used first (at most 12). */
function sameRoot(w: Word, skip: Set<string>): string[] {
  return (byRoot.get(rootWord(w.word)) ?? []).filter((x) => x !== w.word && !skip.has(x)).sort((a, b) => (byWord.get(b)?.frequency ?? 0) - (byWord.get(a)?.frequency ?? 0)).slice(0, 12);
}

/** A word written plainly for root matching: no accents, rr = r, ll = l (bjerr, bjer, bier). */
const rootNorm = (x: string) => x.toLowerCase().normalize("NFC").replace(/[âáà]/g, "a").replace(/[êéè]/g, "e").replace(/[îí]/g, "i").replace(/[ôó]/g, "o").replace(/[ûú]/g, "u").replace(/ŷ/g, "y");
/** The prefix z-/zh-/s-/sh- before a consonant: zbier = z- + bier, shkul = sh- + kul. */
const ROOT_PREFIX = /^(zh|sh|z|s)(?=(?:gj|nj|xh|th|dh|ll|rr|[bcçdfghklmnpqrtvx]))(?=.{3})/;
/** The consonants of a word in order, the prefix left out: bjerr, bier → br; biret → brt; zbirem → brm. */
function rootSkeleton(x: string): string {
  return rootNorm(x).replace(ROOT_PREFIX, "").replace(/gj/g, "G").replace(/nj/g, "N").replace(/xh/g, "X").replace(/zh/g, "Z").replace(/sh/g, "S").replace(/th/g, "T").replace(/dh/g, "D")
    .replace(/[aeëiouyj]/g, "").replace(/(.)\1+/g, "$1");
}
/**
 * The words of one family that share a root with this word: the shortest consonant frame they have in common
 * (br for bjerr, never more than two consonants shorter than its own), and every word built on it with at most
 * two more consonants (biret, zbirem, bjerrun).
 * Only words already linked by meaning are compared, so a short frame cannot pull in a stranger.
 */
function rootGroup(word: string, members: string[]): string[] {
  const me = rootSkeleton(word);
  if (me.length < 2) return [];
  const anchor = [...members, word].map(rootSkeleton).filter((s) => s.length >= Math.max(2, me.length - 2) && me.startsWith(s)).sort((a, b) => a.length - b.length)[0] ?? me;
  return [word, ...members.filter((x) => x !== word && rootSkeleton(x).startsWith(anchor) && rootSkeleton(x).length <= anchor.length + 2)];
}

/**
 * Meyer (1891) notes where an Arbëresh form is said: "(cal. Rada)", "(sic. Piana)". Calabria, Sicily and Piana
 * (Hora e Arbëreshëvet) are read from the note, so the form shows its place and goes on the map.
 */
function meyerPlaces(note: string): string[] {
  const out: string[] = [];
  if (/\bPiana\b/.test(note)) out.push("Hora e Arbëreshëvet");
  else if (/\bsic\./.test(note)) out.push("Sicili");
  if (/\bcal\./.test(note)) out.push("Kalabri");
  // Arvanite towns in Greece: "(gr. Kranidi)", "(gr. Poros, Reinhold)"; a bare "(gr.)" names no place
  const GR: [RegExp, string][] = [[/\bKranidi\b/, "Kranidi"], [/\bPoros\b/, "Poros"], [/\bHydra\b/, "Hidra"], [/\b(Spetses|Spezzia)\b/, "Spetse"], [/\bAthens\b/, "Athinë"]];
  if (/\bgr\./.test(note)) for (const [re, place] of GR) if (re.test(note)) out.push(place);
  return out;
}
/** A place may stand for a row of this dialect: Gheg and Tosk places mix at the border, Italy and Greece do not. */
function sameArea(p: string, dialect: string): boolean {
  const pd = PLACES[p]?.dialect;
  return !pd || pd === dialect || ((pd === "gheg" || pd === "tosk") && (dialect === "gheg" || dialect === "tosk"));
}
/**
 * Where the dialect books say a form is used: Kristoforidhi's region column, Jungg's Shkodër. Keyed by form and
 * dialect ("rekë|arvanitika"), since one spelling can be two words in two dialects (Arvanitika rekë "trousers" of
 * Kranidi, Arbëresh rekë "brook" of Calabria). A place in another dialect's area is dropped ("gr., cal." rows).
 */
const placeOf = new Map<string, string>();
/** The pins of a form in a dialect: its places that are on the map. */
function pinsOf(form: string, d: Dialect): string[] {
  const raw = placeOf.get(`${form}|${d}`) ?? "";
  return PLACES[raw] ? [raw] : raw.split(/,\s*/).filter((p) => PLACES[p]);
}
{
  const PLACE: Record<string, string> = { Σ: "Shkodër", bogdan: "Bogdani", Budi: "Budi", Jakovë: "Gjakovë", Jakova: "Gjakovë" };
  const dir = path.join(process.cwd(), "dialekte");
  for (const [file, fixed] of [["bardhi-1635.tsv", ""], ["meyer-1891.tsv", ""], ["kristoforidhi-1904.tsv", ""], ["gazulli-1942.tsv", ""], ["dozon-1879.tsv", ""], ["jungg-1895.tsv", "Shkodër"], ["folesit.tsv", ""], ["si-e-thua.tsv", ""], ["xylander-1835.tsv", ""], ["voskopojari-1802.tsv", ""], ["bashkimi-1908.tsv", "Shkodër"], ["reinhold-1855.tsv", ""], ["busetti-1911.tsv", "Shkodër"], ["weigand-1914.tsv", ""], ["meyer-1896.tsv", ""], ["leake-1814.tsv", ""], ["fiorilli-2002.tsv", ""], ["gallo-sanmarzano.tsv", ""], ["massaro-2010.tsv", ""], ["molise-arberesh.tsv", ""], ["studime-arberesh.tsv", ""], ["studime-dialektore.tsv", ""], ["korpus-dialektor.tsv", ""], ["fjalor-arberesh.tsv", ""], ["libra-te-vjeter.tsv", ""], ["ndreca-1972.tsv", ""], ["korpus-i-folur.tsv", "Kosovë"], ["arvanitika-living.tsv", ""], ["hplt.tsv", ""], ["letersia-gege.tsv", ""], ["mitko-1878.tsv", ""], ["shqipopedia-arberesh.tsv", ""], ["wikivoyage-arberesh.tsv", ""]] as const) {
    const f = path.join(dir, file);
    if (!fs.existsSync(f)) continue;
    for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
      if (!line || line.startsWith("#")) continue;
      const cols = line.split("\t");
      const region = fixed || (file === "meyer-1891.tsv" ? meyerPlaces(cols[7] ?? "").join(", ") : cols[7]) || "";
      // speakers' words name their towns as written (Tetovë, Gostivar, Kërçovë)
      const place = file === "folesit.tsv" || file === "si-e-thua.tsv" || file === "meyer-1891.tsv" || file === "massaro-2010.tsv" ? region : PLACE[region] ?? (/^[A-ZÇË][a-zçë]+$/.test(region) && region !== "Arbëresh" ? region : "");
      // a cell may name several places ("Kalabri, Sicili"): keep those in the row's own dialect area
      const own = (place || "").split(/,\s*/).filter((p) => p && sameArea(p, cols[1])).join(", ");
      const key = `${cols[0]}|${cols[1]}`;
      if (own && !placeOf.has(key)) placeOf.set(key, own);
    }
  }
}


// ── "Në librat e vjetër": the dated books a word or its dialect forms come from (src/data/burimet-histori.ts) ──
const BOOK_OF = new Map<string, SourceStory>();
for (const st of SOURCE_STORIES) if (st.kind === "book" && st.year) for (const id of st.ids) BOOK_OF.set(id, st);
/** A short name for a book: the author's surname and the year (Meyer 1891); groups of books by their title. */
function bookName(st: SourceStory): string {
  const year = st.yearLabel ?? String(st.year);
  if (/,| e /.test(st.author) || /^(Shoqnia|Libra)/.test(st.author) || /^Libra/.test(st.title)) {
    const short: Record<string, string> = { "letersia-gege": "Letërsia gege", "libra-te-vjeter": "Libra të vjetër", "bashkimi-1908": "Bashkimi", "bufli-rocchi-2021": "Bufli e Rocchi" };
    return `${short[st.slug] ?? st.title} ${year}`;
  }
  return `${st.author.split(" ").pop()} ${year}`;
}
/** A short name of any source for a line on a word page: a dated book as above (Meyer 1891), else a plain name. */
const SOURCE_SHORT: Partial<Record<SourceId, string>> = {
  "en-wiktionary": "Wiktionary", "sq-wiktionary": "Wikifjalori", "wiktionary-other": "Wiktionary", wikidata: "Wikidata",
  folesit: "folës vendas", "si-e-thua": "Si e thua ti?", hplt: "korpusi HPLT", macocu: "korpusi MaCoCu",
  "wikipedia-sq": "Wikipedia", "korpus-gege": "korpus i gegërishtes", "rregull-gege": "rregull i gegërishtes",
  "korpus-dialektor": "korpus dialektor", "korpus-i-folur": "korpus i së folurës", "fjalor-arberesh": "fjalor arbëresh",
  "studime-arberesh": "studime arbëreshe", "studime-dialektore": "studime dialektore", "arvanitika-living": "Arvanitika Living", "shqipopedia-arberesh": "Shqipopedia", "wikivoyage-arberesh": "Wikivoyage",
  albanet: "Albanet", tatoeba: "Tatoeba", editor: "redaktori", "hunspell-sq": "Hunspell",
  "massaro-2010": "Massaro 2010", "gallo-sanmarzano": "Gallo", "molise-arberesh": "fjalor i Molizes", dhora: "Dhora", "morina-juridik": "fjalor juridik",
};
function sourceShort(id: SourceId): string {
  const st = BOOK_OF.get(id);
  return st ? bookName(st) : SOURCE_SHORT[id] ?? SOURCES[id]?.name ?? id;
}
/**
 * The standard form a dialect row stands for, when it is a form of its word and not the word itself (9th column of
 * dialekte/*.tsv): biret (Arbëresh) is humbet, the verb is humb.
 */
const stdFormOf = new Map<string, string>();
/**
 * Forms the editor marked as the dialect's own way of saying the word, by giving the word itself in the 9th column:
 * Gheg zemra for zemër looks like the standard "the heart", but it is how Gheg names the word. "zemra|zemër".
 */
const ownForm = new Set<string>();
const isOwn = (x: string, w: Word) => ownForm.has(`${x}|${w.word}`) && sameWord(x, w);
/** onMap and inflectedForm, with the editor's own forms always the word itself. */
const onMapHere = (x: string, w: Word) => isOwn(x, w) || onMap(x, w);
const inflectedHere = (x: string, w: Word) => !isOwn(x, w) && inflectedForm(x, w);

/**
 * A page that is only an inflected form of a dialect word's standard word (Gheg zemres for zemër, Arbëresh mogha for
 * mollë). It stays on the site and in search here, but out of Google and the sitemap: a young site gets a small crawl,
 * and thousands of pages that only say "a form of zemër" make Google think less of the words themselves.
 */
function formOnly(w: Word): boolean {
  const v = w.variantOf?.[0];
  if (!v || v.kind === "alternative" || w.dialects?.length || w.examples?.length) return false;
  const std = byWord.get(v.word);
  // the Gheg and Arbëresh first person is how the dialect names the verb (dashuronj for dashuroj), not a form of it
  if (std && /oj$/.test(std.word) && w.word === std.word.replace(/oj$/, "onj")) return false;
  return !!std && inflectedHere(w.word, std);
}

/**
 * The word's own dialect forms, as each dialect says it (never an inflected form or another word): moghë for mollë.
 * The dialects take turns (zêmër, zëmër, zëmbra, zêmbër…), so a long Gheg list does not push out the Arbëresh form.
 */
function dialectForms(w: Word): { form: string; dialect: Dialect; place?: string }[] {
  const seen = new Set<string>();
  const per = DIALECT_ORDER.map((d) => {
    const list: { form: string; dialect: Dialect; place?: string }[] = [];
    for (const x of w.dialects ?? [])
      if (x.dialect === d && x.form !== w.word && !seen.has(`${x.form}|${d}`) && onMapHere(x.form, w)) {
        seen.add(`${x.form}|${d}`);
        list.push({ form: x.form, dialect: d, place: placeOf.get(`${x.form}|${d}`) });
      }
    return list;
  });
  const out: { form: string; dialect: Dialect; place?: string }[] = [];
  for (let i = 0; per.some((l) => l.length > i); i++) for (const l of per) if (l[i]) out.push(l[i]);
  return out;
}

/** "Në arbërisht moghë, në gegërisht mola." for the page's description in search results. */
function dialectSentence(forms: { form: string; dialect: Dialect }[]): string {
  const by = DIALECT_ORDER.map((d) => [d, forms.filter((x) => x.dialect === d).slice(0, 2).map((x) => x.form)] as const).filter(([, f]) => f.length).slice(0, 3);
  if (!by.length) return "";
  const s = by.map(([d, f]) => `në ${DIALECT_ADV[d][0]} ${f.join(" a ")}`).join(", ");
  return `${s[0].toUpperCase()}${s.slice(1)}.`;
}

/** One plain line under the meaning: the dialect forms as links, in the page itself (the full card and map load later). */
/**
 * A dialect form spelled like a different standard word: arbërisht «mënd» means mund, while standard «mënd» is
 * another word. Returns that standard word and the start of its meaning, or undefined when the two are one word
 * (a variant, or one description names the other).
 */
const HOMO_STOP = new Set("që për një nga dhe ose edhe por mbi nën prej deri jo nuk janë është ishte formë fjalë fjalës trajtë dikujt diçka diçkaje dikush dikë mund bën bëj bëhet zakonisht shumë pak gjë send njeri vend kohë mënyrë tjetër tjetrin përdoret thuhet sidomos cila cili ndaj kur ku si te tek ana pjesa".split(" "));
function homographOf(w: Word, form: string): { word: string; meaning: string } | undefined {
  const o = byWord.get(form);
  if (!o || o === w || o.unverified || o.dialectOnly?.length || o.variantOf?.length || !o.description) return undefined;
  const first = (t: string) => t.replace(/^(Formë|Trajtë|Fjalë)[^«.]*(«[^»]+»)?[^.]*?\.\s*/, "").split(/\.\s+/)[0];
  const names = (t: string, x: string) => new RegExp(`(^|[^a-zçë])${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-zçë]|$)`, "i").test(t);
  if (names(first(o.description.text), w.word) || names(first(w.description?.text ?? ""), o.word)) return undefined;
  // the other word is itself a form of this one ("Trajtë jo standarde e fjalës «zjarr»"), or the two first meanings share a
  // content word (hapëse "vegël për të hapur…", hapës "Mjet për të hapur…"; mllef / mlleh "Mëri, zemërim"): same meaning
  if (new RegExp(`^(Formë|Trajtë)[^«.]*«${w.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}»`).test(o.description.text)) return undefined;
  const stems = (t: string) => new Set(t.toLowerCase().split(/[^a-zçë]+/).filter((x) => x.length >= 4 && !HOMO_STOP.has(x)).map((x) => x.slice(0, 5)));
  const a = stems(first(o.description.text)), b = stems(first(w.description?.text ?? ""));
  if ([...a].some((x) => b.has(x))) return undefined;
  if (closeWords(w).includes(o.word) || closeWords(o).includes(w.word)) return undefined; // robëroj / robnoj "Zë rob"
  if (editorSame.has(`${w.word}|${o.word}`)) return undefined; // korrigjime/sinonime.txt says they mean the same
  // its meaning in a few words: "Trajtë e foljes kam (…)" says what ka is, so that part is the meaning; "Në disa të
  // folme, miell" leads with where it is said, so that part is dropped
  const pre = o.description.text.match(/^((?:Formë|Trajtë)[^.(«]*(?:«[^»]+»)?[^.(]*)/)?.[1];
  const m = (pre && /«|e fjalës|e foljes/.test(pre) ? pre.replace(/[«»]/g, "") : first(o.description.text)).replace(/^Në [^,]+, /, "").replace(/\.$/, "").split(/,|\(/)[0].trim();
  const short = m.split(/\s+/).length > 5 ? m.split(/\s+/).slice(0, 5).join(" ") + "…" : m;
  return { word: o.word, meaning: short.charAt(0).toLowerCase() + short.slice(1) };
}
// HOMO_DEBUG=file.tsv: list every dialect form that gets the "ndryshe nga … i standardit" note, and stop
if (process.env.HOMO_DEBUG) {
  const rows: string[] = [];
  for (const w of words) for (const f of dialectForms(w)) { const o = homographOf(w, f.form); if (o) rows.push([w.word, f.form, f.dialect, o.meaning].join("\t")); }
  fs.writeFileSync(process.env.HOMO_DEBUG, rows.join("\n"));
  console.log("homograph notes:", rows.length);
  process.exit(0);
}
function dialectLine(w: Word): string {
  if (cardHasDialects.has(w.word)) return "";
  const inCard = cardWords.get(w.word);
  const forms = dialectForms(w).filter((x) => !inCard?.has(x.form)).slice(0, 8);
  if (!forms.length) return "";
  const chip = (x: { form: string; dialect: Dialect; place?: string }) => {
    const other = homographOf(w, x.form);
    // a form spelled like another standard word does not link there: arbërisht «mënd» is mund, not the standard «mënd»
    const name = byWord.has(x.form) && !other ? `<a href="${wordUrl(x.form)}" lang="sq">${h(x.form)}</a>` : `<span lang="sq">${h(x.form)}</span>`;
    const where = [bi(DIALECT_ADV[x.dialect][0], DIALECT_ADV[x.dialect][1]), x.place ? h(PLACES[x.place]?.name ?? x.place) : ""].filter(Boolean).join(", ");
    const note = other ? ` <small class="homo-note">${biHtml(`(ndryshe nga <a href="${wordUrl(other.word)}" lang="sq">${h(other.word)}</a> i standardit, ${h(other.meaning)})`, `(not standard <a href="${wordUrl(other.word)}" lang="sq">${h(other.word)}</a>, ${h(other.meaning)})`)}</small>` : "";
    return `<span class="dl-form"><span class="dialect-dot ${x.dialect}" aria-hidden="true"></span>${name} <small>${where}</small>${note}</span>`;
  };
  return `<p class="dialect-line"><b>${bi("Në dialekte", "In the dialects")}</b> ${forms.map(chip).join(" ")}</p>`;
}
/** The sources of each dialect form: "zbier|arberesh" → fjalor-arberesh. */
const formSources = new Map<string, Set<SourceId>>();
{
  const dir = path.join(ROOT, "dialekte");
  for (const file of fs.readdirSync(dir).filter((x) => x.endsWith(".tsv")))
    for (const line of fs.readFileSync(path.join(dir, file), "utf8").split(/\r?\n/)) {
      if (!line || line.startsWith("#")) continue;
      const c = line.split("\t");
      if (c[8]?.trim()) stdFormOf.set(`${c[0]}|${c[1]}`, c[8].trim());
      if (c[8]?.trim() && c[8].trim() === c[4]?.trim()) ownForm.add(`${c[0]}|${c[4].trim()}`);
    }
  for (const w of words) {
    for (const d of w.dialects ?? []) if (d.source) (formSources.get(`${d.form}|${d.dialect}`) ?? formSources.set(`${d.form}|${d.dialect}`, new Set()).get(`${d.form}|${d.dialect}`)!).add(d.source);
    for (const v of w.variantOf ?? []) if (v.kind !== "alternative") (formSources.get(`${w.word}|${v.kind}`) ?? formSources.set(`${w.word}|${v.kind}`, new Set()).get(`${w.word}|${v.kind}`)!).add(v.source);
  }
}
/** Under the description: the books, with their year, that the word or one of its forms was taken from. Never a "year of the word". */
/** Each source's page on /burimet/ (a book, a study, a digital source), by its id. */
const STORY_OF = new Map<string, SourceStory>();
for (const st of SOURCE_STORIES) for (const id of st.ids) if (!STORY_OF.has(id)) STORY_OF.set(id, st);
/** Sources that are never named in the line: the descriptions (named on their own) and machine guesses. */
const NOT_A_SOURCE = new Set<string>(["ai", "auto", "editor"]);
const DIALECT_ADV: Record<string, [string, string]> = {
  gheg: ["gegërisht", "Gheg"], tosk: ["toskërisht", "Tosk"], arberesh: ["arbërisht", "Arbëresh"], arvanitika: ["arvanitisht", "Arvanitika"],
};
/** Where each source's link goes: Wiktionary and Wikifjalori to the word's own entry, the others to /burimet/. */
function sourceLink(id: string, w: Word): string {
  const href =
    id === "en-wiktionary" || id === "wiktionary-other" ? `https://en.wiktionary.org/wiki/${encodeURIComponent(w.word)}#Albanian`
    : id === "sq-wiktionary" ? `https://sq.wiktionary.org/wiki/${encodeURIComponent(w.word)}`
    : STORY_OF.has(id) ? url(`/burimet/${STORY_OF.get(id)!.slug}/`)
    : url("/burimet/");
  const ext = href.startsWith("http") ? ` rel="noopener"` : "";
  return `<a href="${h(href)}"${ext}>${h(sourceShort(id as SourceId))}</a>`;
}
/**
 * "Burimi" or "Burimet", one line under the description: the sources the word itself was taken from, each once, the
 * dated books first, then studies and digital sources. A word no outside source gives says so plainly: a proverb is a
 * folk proverb, any other word was added by the editor. Last, who wrote the description.
 */
function sourcesLine(w: Word): string {
  const ids = new Map<string, { id: string; year: number }>();
  const add = (id: string) => {
    if (NOT_A_SOURCE.has(id)) return;
    const k = BOOK_OF.get(id)?.slug ?? STORY_OF.get(id)?.slug ?? sourceShort(id as SourceId);
    if (!ids.has(k)) ids.set(k, { id, year: BOOK_OF.get(id)?.year ?? 9999 });
  };
  for (const id of w.sources ?? []) add(id);
  for (const e of w.entries) for (const id of e.sources ?? []) add(id);
  // the old books that give its dialect forms are credited here too (the forms themselves show under "Në dialekte")
  for (const d of w.dialects ?? []) if (d.source && BOOK_OF.has(d.source)) add(d.source);
  const list = [...ids.values()].sort((a, b) => a.year - b.year);
  const MAX = 8;
  const parts = list.slice(0, MAX).map((x) => sourceLink(x.id, w));
  if (list.length > MAX) parts.push(biHtml(`e ${list.length - MAX} të tjerë`, `and ${list.length - MAX} more`));
  if (!list.length) parts.push((w.labels ?? []).includes("proverb") ? bi("Fjalë e urtë popullore", "Folk proverb") : bi("Shtuar nga redaktori i FjaloriShqip", "Added by the FjaloriShqip editor"));
  const desc = w.description ? ` · ${bi("Përshkrimi", "Description")} ${bi("shkruar nga FjaloriShqip", "written by FjaloriShqip")}` : "";
  const label = list.length > 1 ? bi("Burimet", "Sources") : bi("Burimi", "Source");
  return `<p class="book-line source-line">${icon.source(14)} <b>${label}:</b> ${parts.join(" · ")}${desc}</p>`;
}
/**
 * The description, easy to read: the main meaning first, then each other meaning on its own short line
 * ("Edhe mposht …", "Si emër, …", "Në arbërisht edhe nuse"), and the examples ("si te «mund të vij»") set off in grey.
 * The text itself is not changed, only laid out.
 */
function descHtml(text: string): string {
  const ex = (s: string) => h(s).replace(/,?\s*si te ((?:«[^»]+»(?:,\s*)?)+)/g, (_m, e: string) => ` <span class="desc-ex">${e.replace(/,\s*$/, "")}</span>`);
  // sentences: a full stop followed by a capital letter or «, not inside «…» or (…)
  const parts: string[] = [];
  let cur = "", depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    cur += c;
    if (c === "«" || c === "(") depth++;
    else if ((c === "»" || c === ")") && depth > 0) depth--;
    else if (c === "." && depth === 0 && /^\s+[A-ZÇË«]/.test(text.slice(i + 1))) { parts.push(cur.trim()); cur = ""; }
  }
  if (cur.trim()) parts.push(cur.trim());
  // "Formë gege e fjalës «mund»." and "Fjalë gege." say what the word is, so they stay with the first meaning
  while (parts.length > 1 && /^(Formë|Trajtë|Fjalë)\b[^.]*\.$/.test(parts[0]) && parts[0].length < 70) parts.splice(0, 2, `${parts[0]} ${parts[1]}`);
  const [main, ...more] = parts;
  const items = more.map((s) => s.replace(/^Edhe\s+/, "").replace(/^./, (c) => c.toUpperCase()));
  return `<div class="word-desc" lang="sq"><p><span class="lang-badge sq">SQ</span> ${ex(main)}</p>${items.length ? `<ul class="desc-more">${items.map((s) => `<li>${ex(s)}</li>`).join("")}</ul>` : ""}</div>`;
}

// ── the map on word pages: where the forms of a word are said (src/site/harta.ts) ──
/** Sources that are dated books (src/data/burimet-histori.ts): a word found in one is an old word. */
const DATED_BOOKS = new Set<string>(SOURCE_STORIES.filter((x) => x.kind === "book").flatMap((x) => x.ids));
/** For each standard word: its dialect forms with the places the books and speakers give. */
const mapFormsOf = new Map<string, MapForm[]>();
/** A standard word that a dialect uses with another meaning: brekë → Arbëresh "pantallona" (Sicili, Shqipopedia). */
type OtherSense = { dialect: Dialect; std: string; places: string[]; sources: SourceId[] };
const otherSensesOf = new Map<string, OtherSense[]>();
{
  const FIXED: Record<string, string> = { "jungg-1895.tsv": "Shkodër", "bashkimi-1908.tsv": "Shkodër", "busetti-1911.tsv": "Shkodër", "korpus-i-folur.tsv": "Kosovë" };
  const dir = path.join(process.cwd(), "dialekte");
  for (const file of fs.readdirSync(dir).filter((x) => x.endsWith(".tsv"))) {
    for (const line of fs.readFileSync(path.join(dir, file), "utf8").split(/\r?\n/)) {
      if (!line || line.startsWith("#")) continue;
      const c = line.split("\t");
      const [form, dialect, , , std] = c;
      if (!form || !std || !byWord.has(std) || !(DIALECTS as string[]).includes(dialect)) continue;
      const raw = FIXED[file] ?? (file === "meyer-1891.tsv" ? meyerPlaces(c[7] ?? "").join(", ") : (c[7] ?? "").trim());
      // a cell may name several places: "Tetovë, Gostivar, Kërçovë" is one entry, "Pukë; Mirditë" two
      // and only places in the row's own dialect area: a Meyer row "(gr., cal.)" of Arvanitika gets no Calabrian pin
      const places = (PLACES[raw] ? [raw] : raw.split(/[;,]\s*/).filter((p) => PLACES[p])).filter((p) => sameArea(p, dialect));
      const list = mapFormsOf.get(std) ?? mapFormsOf.set(std, []).get(std)!;
      const e = list.find((x) => x.form === form && x.dialect === dialect);
      if (e) { for (const p of places) if (!e.places.includes(p)) e.places.push(p); }
      else list.push({ form, dialect: dialect as Dialect, places });
      // the same spelling as a standard word, with another meaning in the dialect (Arbëresh brekë = pantallona):
      // not an inflected form (9th column), which is a form of its word and not a second meaning
      if (form !== std && byWord.has(form) && !c[8]?.trim()) {
        const senses = otherSensesOf.get(form) ?? otherSensesOf.set(form, []).get(form)!;
        const o = senses.find((x) => x.dialect === dialect && x.std === std);
        const src = file.replace(/\.tsv$/, "") as SourceId;
        if (o) { for (const p of places) if (!o.places.includes(p)) o.places.push(p); if (!o.sources.includes(src)) o.sources.push(src); }
        else senses.push({ dialect: dialect as Dialect, std, places: [...places], sources: [src] });
      }
    }
  }
}
// forms a source records exactly like the standard word (njejte/njejte.tsv): the map marks those places too
{
  const f = path.join(process.cwd(), "njejte", "njejte.tsv");
  if (fs.existsSync(f))
    for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
      if (!line || line.startsWith("#")) continue;
      const [form, dialect, std, place] = line.split("\t");
      if (!byWord.has(std) || !(DIALECTS as string[]).includes(dialect)) continue;
      const list = mapFormsOf.get(std) ?? mapFormsOf.set(std, []).get(std)!;
      const e = list.find((x) => x.form === form && x.dialect === dialect);
      const places = place && PLACES[place] ? [place] : [];
      if (e) { for (const p of places) if (!e.places.includes(p)) e.places.push(p); }
      else list.push({ form, dialect: dialect as Dialect, places });
    }
}
function mapCard(w: Word): string {
  const fam = family(w);
  // the map is about this page's word: the family's main word only when it is the same word spelled another way
  // (nênvizoj → nënvizoj), never a word with the same meaning (domosdoshmëri is not kusht)
  // a page that is a recorded form of a word (ushtrojshim, «Formë gege e fjalës ushtroj») shows that word's map
  const formOf = w.variantOf?.length ? byWord.get(w.variantOf[0].word) : undefined;
  const main = formOf ?? (fam && fam.main !== w && sameWord(w.word, fam.main) ? fam.main : w);
  // the map shows the word as each dialect says it (Gheg des for vdes): never an inflected form (vdekuna, vdig)
  // or another word with the same meaning (kath for mjegull)
  const forms: MapForm[] = (mapFormsOf.get(main.word) ?? []).filter((x) => onMapHere(x.form, main));
  for (const d of main.dialects ?? []) if (onMapHere(d.form, main) && !forms.some((x) => x.form === d.form && x.dialect === d.dialect)) forms.push({ form: d.form, dialect: d.dialect, places: [] });
  // an inflected form that shows the plain word with a regular sound change (Kosovo kapuqi → kapuq): the plain form
  for (const x of mapFormsOf.get(main.word) ?? []) {
    const plain = onMapHere(x.form, main) ? undefined : plainOfInflected(x.form, main);
    if (!plain) continue;
    const e = forms.find((y) => y.form === plain && y.dialect === x.dialect);
    if (e) { for (const p of x.places) if (!e.places.includes(p)) e.places.push(p); }
    else forms.push({ form: plain, dialect: x.dialect, places: [...x.places] });
  }
  // a dialect word's own page (lângcinë, or nênvizoj for nënvizoj): the word itself, in its dialect, where the books place it
  // the family card's dialect forms that are this same word (nênvizoj on the page of nënvizoj)
  // on the family's main word, also the other dialect words its card lists (Arbëresh jëmë on the map of nënë), so the
  // map and the card agree; not a form spelled like another word (Tosk nenë, a plant) and not an inflected form (nanën)
  // only the plain form of another word (jëmë of ëmë), never an inflected one (Gheg bajna of bëj)
  const cardWord = (form: string) => {
    if (fam?.main !== main || homographOf(main, form)) return false;
    const own = byWord.get(byWord.get(form)?.variantOf?.[0]?.word ?? "");
    return !!own && own !== main && onMapHere(form, own) && !inflectedHere(form, own);
  };
  for (const [form, ds] of fam?.dialects ?? [])
    if (onMapHere(form, main) || cardWord(form)) for (const d of ds) if (!forms.some((y) => y.form === form && y.dialect === d)) forms.push({ form, dialect: d, places: pinsOf(form, d) });
  for (const x of main === w ? [w] : [main, w])
    for (const d of x.dialectOnly ?? [])
      if ((x === main || onMapHere(x.word, main)) && !forms.some((y) => y.form === x.word && y.dialect === d))
        forms.push({ form: x.word, dialect: d, places: pinsOf(x.word, d) });
  // the places where a dialect uses this word with another meaning (Sicili: brekë = pantallona)
  // (also this page's own word when the map is its main word's: drejt = djathtë on the map of drejtë)
  for (const x of new Set([main.word, w.word]))
    for (const o of otherSensesOf.get(x) ?? [])
      if (o.places.length) forms.push({ form: `${x} = ${o.std}`, dialect: o.dialect, places: [...o.places] });
  if (!forms.length) return "";
  // the form nearest the standard word first: it is the one written in the dialect's area
  const near = (f: string) => lev(standardReading(f, main), main.word);
  forms.sort((a, b) => near(a.form) - near(b.form));
  const places = placeList(forms);
  const dialects = DIALECT_ORDER.filter((d) => forms.some((x) => x.dialect === d));
  // the standard language is built on Tosk: with no other Tosk form, the south shows the standard word
  // (not for a word that only a dialect has: it has no standard form to show)
  const same: Dialect[] = dialects.includes("tosk") || main.dialectOnly?.length ? [] : ["tosk"];
  // other dialects we hold no form for: nothing is drawn there, the legend only asks
  const unknown = DIALECT_ORDER.filter((d) => !dialects.includes(d) && !same.includes(d));
  const other = (x: string) => /^(.+) = (.+)$/.exec(x);
  const formLink = (x: string) => other(x) && byWord.has(other(x)![2]) ? `<b lang="sq">${h(other(x)![1])}</b> = <a href="${wordUrl(other(x)![2])}" lang="sq">${h(other(x)![2])}</a>` : (byWord.has(x) && x !== w.word ?`<a href="${wordUrl(x)}" lang="sq">${h(x)}</a>` : `<b lang="sq">${h(x)}</b>`);
  return `<section class="card harta-card">
  <h2>${icon.map(18)} ${bi("Ku thuhet", "Where it is said")}</h2>
  <figure class="harta">
    ${wordMapSvg(forms, asset("harta.svg"), `Harta e formave të fjalës «${main.word}» / Map of the forms of «${main.word}»`, { dialects: same, word: main.word })}
    <figcaption class="harta-legend">${dialects.map((d) => `<span><span class="dialect-dot ${d}" aria-hidden="true"></span>${t(d)}</span>`).join("")}${
      same.length ? `<span class="harta-same">${same.map((d) => t(d)).join(", ")}: ${bi(`si në standard, «${h(main.word)}», sepse burimet tona nuk japin formë tjetër`, `as in the standard, «${h(main.word)}», since our sources give no other form`)}</span>` : ""
    }${
      unknown.length ? `<span class="harta-missing">${unknown.map((d) => t(d)).join(", ")}: ${bi("ende pa të dhëna, na tregoni si e thoni", "no data yet, tell us how you say it")}</span>` : ""
    }</figcaption>
  </figure>
  ${places.length ? `<ul class="harta-places">${places.map((p) => `<li><span class="dialect-dot ${p.dialect}" aria-hidden="true"></span><span class="pl">${h(p.name)}</span> ${p.forms.slice(0, 6).map(formLink).join(", ")}</li>`).join("")}</ul>` : ""}
  <div class="harta-add">
    <p>${bi("Kjo fjalë thuhet ndryshe në vendin tuaj, ose e thoni njëlloj? Na tregoni dhe vendi juaj do të shfaqet në hartë.", "Is this word said differently where you are from, or just the same? Tell us and your place will appear on the map.")}</p>
    <button type="button" class="btn btn-primary btn-sm" data-sithua-open>${icon.map(14)} ${bi("Si e thoni në vendin tuaj?", "How do you say it where you are from?")}</button>
  </div>
  <p class="muted harta-note">${bi(
    "Zonat e dialekteve janë të përafërta, sepse kufijtë ndërmjet tyre nuk janë vija. Vendet vijnë nga librat, studimet dhe folësit që përmenden te faqja «Burimet».",
    "The dialect areas are approximate, because the borders between dialects are not lines. The places come from the books, studies and speakers named on the Sources page.",
  )}</p>
</section>`;
}

function sameMeaningCard(w: Word): string {
  const fam = family(w);
  const albanian = albanianAlternatives(w);
  const shown = new Set<string>(fam ? [fam.main.word, ...fam.others, ...fam.dialects.keys(), ...fam.other] : albanian);
  const root = sameRoot(w, shown);
  const senses = otherSensesOf.get(w.word) ?? [];
  if (!fam && !albanian.length && !root.length && !senses.length) return "";
  // this word with another meaning in a dialect, in that dialect's row: «brekë = pantallona», Sicili · Shqipopedia
  const senseChips = (d: Dialect, skip?: Set<string>) =>
    senses.filter((o) => o.dialect === d && !skip?.has(o.std)).slice(0, 6).map((o) => {
      const note = [...o.places.map((p) => PLACES[p]?.name ?? p), ...new Set(o.sources.map(sourceShort))].slice(0, 3).join(" · ");
      return `<a class="syn-chip" href="${wordUrl(o.std)}" lang="sq"><span class="w">${h(w.word)} = ${h(o.std)}</span>${note ? `<small>${h(note)}</small>` : ""}</a>`;
    }).join("");
  // the hint under each chip: the Albanian description in Albanian mode, the English meaning in English mode
  const cut = (s: string) => (s.length > 28 ? `${s.slice(0, 26)}…` : s);
  const meaning = (x: string) => {
    const word = byWord.get(x);
    if (!word) return "";
    const g = shortGloss(word);
    const en = g && !g.startsWith("→") ? cut(g) : "";
    const sq = word.description ? cut(word.description.text.replace(/^(Formë \S+|Trajtë [^«]*) e fjalës «[^»]+»[.:] /, "").replace(/\.$/, "")) : "";
    if (!sq && !en) return "";
    return `<small>${bi(sq || en, en || sq)}</small>`;
  };
  const chip = (x: string, cls = "", gloss = true) => {
    const here = x === w.word ? " here" : "";
    return byWord.has(x) && !here
      ? `<a class="syn-chip${cls}" href="${wordUrl(x)}" lang="sq"><span class="w">${h(x)}</span>${gloss ? meaning(x) : ""}</a>`
      : `<span class="syn-chip${cls}${here}"${here ? ` aria-current="page"` : ""}><span class="w" lang="sq">${h(x)}</span>${here ? `<small>${bi("kjo fjalë", "this word")}</small>` : gloss ? meaning(x) : ""}</span>`;
  };
  const row = (title: string, chips: string, cls = "") => `<div class="syn-row${cls}"><h3>${title}</h3><div class="syn-chips">${chips}</div></div>`;
  const rows: string[] = [];
  if (albanian.length && !fam) rows.push(row(`${bi("Fjala shqipe", "The Albanian word")} <small>${bi("në vend të fjalës së huazuar", "instead of the borrowed word")}</small>`, albanian.map((x) => chip(x)).join(""), " albanian-row"));
  if (fam) {
    rows.push(row(bi("Fjala kryesore", "Main word"), chip(fam.main.word, " main"), " main-row"));
    if (fam.others.length) rows.push(row(bi("Fjalë të tjera me të njëjtin kuptim", "Other words with the same meaning"), fam.others.map((x) => chip(x)).join("")));
    // the place (or old writer) a dialect book gives for the form: dinok (Krujë), agjnoj (Budi)
    // and the sources that give it, so it is clear what comes from where (bjer: Kalabri, Sicili · Meyer 1891)
    const srcs = (x: string, d: Dialect) => [...(formSources.get(`${x}|${d}`) ?? [])].filter((s) => s !== "ai").map(sourceShort);
    const where = (x: string, d: Dialect) => [placeOf.get(`${x}|${d}`), ...new Set(srcs(x, d))].filter(Boolean).slice(0, 3).join(" · ");
    const place = (x: string, d: Dialect) => (where(x, d) ? `<small>${h(where(x, d))}</small>` : "");
    // a form spelled like a different standard word (arbërisht «mënd» for mund, standard «mënd» = to suckle) does not link
    // there and says so, the way the line at the top of the page used to
    const placed = (d: Dialect) => (x: string) => {
      const other = homographOf(w, x) ?? (fam.main !== w ? homographOf(fam.main, x) : undefined);
      if (!other) return chip(x, "", false).replace(/<\/(a|span)>$/, `${place(x, d)}</$1>`);
      const note = biHtml(`ndryshe nga <a href="${wordUrl(other.word)}" lang="sq">${h(other.word)}</a> i standardit, ${h(other.meaning)}`, `not standard <a href="${wordUrl(other.word)}" lang="sq">${h(other.word)}</a>, ${h(other.meaning)}`);
      return `<span class="syn-chip"><span class="w" lang="sq">${h(x)}</span>${place(x, d)}<small class="homo-note">${note}</small></span>`;
    };
    // each dialect's row holds the ways it says the word (des for vdes), then its inflected forms (vdekuna, vdig),
    // each saying which standard form it is (biret: humbet): all in one row per dialect, not repeated in a row of their own
    // a dialect meaning that only repeats the family's meaning (falem = përshëndes on the page of falem) is left out
    const sameAsFamily = new Set([fam.main.word, ...fam.others]);
    const kin = [fam.main, ...fam.others.map((o) => byWord.get(o)).filter((o): o is Word => !!o)];
    for (const d of DIALECT_ORDER) {
      const all = [...fam.dialects].filter(([, ds]) => ds.includes(d)).map(([f]) => f);
      // an inflected form of the main word or of another word of the family (ngordhun of ngordh)
      const forms = all.filter((x) => !kin.some((k) => inflectedHere(x, k)));
      const inflected = all.filter((x) => !forms.includes(x)).slice(0, 8).map((x) => {
        const std = stdFormOf.get(`${x}|${d}`);
        const tail = [std ? `= ${h(std)}` : "", where(x, d) ? h(where(x, d)) : ""].filter(Boolean).join(" · ");
        return chip(x, "", false).replace(/<\/(a|span)>$/, `${tail ? `<small>${tail}</small>` : ""}</$1>`);
      }).join("");
      const meanings = senses.filter((o) => o.dialect === d && !sameAsFamily.has(o.std)).length ? senseChips(d, sameAsFamily) : "";
      if (forms.length || inflected || meanings) rows.push(row(`<span class="dialect-dot ${d}"></span>${t(d)}`, forms.slice(0, 12).map(placed(d)).join("") + inflected + meanings));
    }
    // forms of one root across the standard and the dialects: bjerr, bierr, bjer, biret, zbier (z- + bier)
    if (w.word !== fam.main.word) {
      const dialectsOf = (x: string) => fam.dialects.get(x) ?? [];
      const members = [...new Set([fam.main.word, ...fam.others, ...fam.dialects.keys()])];
      const group = rootGroup(w.word, members);
      if (group.length >= 3)
        rows.push(row(bi("Nga e njëjta rrënjë", "From the same root"), group.slice(0, 12).map((x) => {
          const ds = dialectsOf(x);
          const bw = byWord.get(x);
          const what = ds.length ? ds.map((d) => t(d)).join(", ") : bw?.dialectOnly?.length ? bw.dialectOnly.map((d) => t(d)).join(", ") : bw ? bi("standard", "standard") : "";
          // the prefix is named only when the family also has the form without it (zbier beside bier, not shtrembëroj)
          const pre0 = ROOT_PREFIX.exec(rootNorm(x))?.[1];
          const pre = pre0 && group.some((y) => !rootNorm(y).startsWith(pre0)) ? pre0 : undefined;
          const note = [what, pre ? bi(`me parashtesën ${pre}-`, `with the prefix ${pre}-`) : ""].filter(Boolean).join(" · ");
          return chip(x, "", false).replace(/<\/(a|span)>$/, `${x === w.word ? "" : `<small>${note}</small>`}</$1>`);
        }).join("")));
    }
    if (fam.other.length) rows.push(row(bi("Për kuptimet e tjera", "For its other meanings"), fam.other.slice(0, 4).map((x) => chip(x, " also")).join("")));
  } else for (const d of DIALECT_ORDER) if (senseChips(d)) rows.push(row(`<span class="dialect-dot ${d}"></span>${t(d)}`, senseChips(d)));
  if (root.length) rows.push(row(bi("Fjalë nga e njëjta rrënjë", "Words from the same root"), root.map((x) => chip(x, " also")).join("")));
  return `<section class="card same-meaning">
  <h2>${icon.layers(18)} ${bi("Familja e fjalës", "Word family")}</h2>
  ${rows.join("\n  ")}
</section>`;
}

// ── letter pages ─────────────────────────────────────────────────────────────
function letterNav(active: string, withCounts = false): string {
  return `<nav class="letters${withCounts ? " letters-tiles" : ""}" aria-label="${h("Alfabeti")}">${ALPHABET.map(
    (l) =>
      `<a href="${letterUrl(l)}"${l === active ? ' aria-current="page"' : ""}><span class="l">${h(l.charAt(0).toUpperCase() + l.slice(1))}</span>${withCounts ? `<small>${num(letterCounts.get(l) ?? 0)}</small>` : ""}</a>`,
  ).join("")}</nav>`;
}

function shortGloss(w: Word): string {
  const s = w.entries.flatMap((e) => e.senses).find((x) => x.lang === "en");
  const g = s ? (s.source === "auto" ? `≈ ${s.gloss.replace(/[“”]/g, "")}` : s.gloss) : w.variantOf?.length ? `→ ${w.variantOf[0].word}` : "";
  return g.length > 70 ? `${g.slice(0, 67)}…` : g;
}

const short = (x: string) => (x.length > 70 ? `${x.slice(0, 67)}…` : x);

function wordCard(w: Word): string {
  const e = w.entries[0];
  const dialect = w.variantOf?.[0]?.kind;
  const gloss = shortGloss(w);
  return `<li><a href="${wordUrl(w.word)}"><span class="wc-word" lang="sq">${h(w.word)}</span>${e && e.pos !== "other" ? `<span class="wc-pos">${bi(POS_SQ[e.pos], POS_EN[e.pos])}</span>` : dialect && dialect !== "alternative" ? `<span class="wc-pos"><span class="dialect-dot ${dialect}"></span>${dialect === "gheg" ? t("gheg") : t("tosk")}</span>` : ""}<span class="wc-gloss">${w.description ? `<span data-ui="sq">${h(short(w.description.text))}</span><span data-ui="en">${gloss ? h(gloss) : h(short(w.description.text))}</span>` : gloss ? h(gloss) : `<i class="no-meaning">${bi("ende pa kuptim", "no meaning yet")}</i>`}</span></a></li>`;
}

function letterPages(): number {
  let n = 0;
  for (const l of ALPHABET) {
    const list = words.filter((w) => firstLetter(w.word) === l);
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const L = h(l.charAt(0).toUpperCase() + l.slice(1));
    for (let p = 1; p <= pages; p++) {
      const chunk = list.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE);
      const pager =
        pages > 1
          ? `<nav class="pager" aria-label="${h("Faqet")}">${Array.from({ length: pages }, (_, i) => i + 1)
              .map((i) => `<a href="${url(`/shkronja/${encodeURIComponent(l)}/${i === 1 ? "" : `${i}/`}`)}"${i === p ? ' aria-current="page"' : ""}>${i}</a>`)
              .join("")}</nav>`
          : "";
      const range = chunk.length ? `${h(chunk[0].word)} – ${h(chunk[chunk.length - 1].word)}` : "";
      const body = `
${breadcrumbs([[t("home"), url("/")], [t("browse"), url("/shkronja/a/")], [`${t("letter")} ${L}`, null]])}
<header class="letter-head">
  <span class="big-letter" aria-hidden="true">${L}</span>
  <div>
    <h1>${t("letter")} ${L}</h1>
    <p class="muted">${num(list.length)} ${t("words")}${pages > 1 ? ` · ${t("page")} ${p}/${pages} · ${range}` : ""}</p>
  </div>
</header>
${letterNav(l)}
${pager}
${chunk.length ? `<ul class="word-grid">${chunk.map(wordCard).join("")}</ul>` : `<p class="empty">${bi("Ende nuk ka fjalë me këtë shkronjë.", "No words with this letter yet.")}</p>`}
${pager}`;
      write(`shkronja/${l}/${p === 1 ? "" : `${p}/`}index.html`, layout({
          title: `${l.toUpperCase()} — fjalët shqipe${pages > 1 ? ` (${p}/${pages})` : ""} | FjaloriShqip`,
          description: `Fjalët shqipe që fillojnë me ${l.toUpperCase()}${pages > 1 ? `, faqja ${p} nga ${pages}` : ""}: ${num(list.length)} fjalë, secila me përshkrimin në shqip.`,
          body,
          active: "browse",
          canonical: `/shkronja/${encodeURIComponent(l)}/${p === 1 ? "" : `${p}/`}`,
        }));
      n++;
    }
  }
  return n;
}

// ── home ─────────────────────────────────────────────────────────────────────
function featureTile(ic: string, title: string, text: string, href: string): string {
  return `<a class="feature-tile card" href="${href}"><span class="tile-icon">${ic}</span><h3>${title}</h3><p>${text}</p></a>`;
}

function homePage(): string {
  const body = `
<section class="hero">
  <p class="kicker">${bi("Çdo fjalë · Çdo dialekt · Falas", "Every word · Every dialect · Free")}</p>
  <h1>${bi("Fjalori shqip me", "The Albanian dictionary of")} <span class="accent">${bi("të gjitha dialektet", "every dialect")}</span></h1>
  <p class="lead">${biHtml(
    "<strong>Çdo fjalë e ruajtur është një copë historie e shpëtuar.</strong> Këtu ruhen fjalët standarde, gege, toske, arbëreshe e arvanitase, bashkë me fjalët e vjetra që po harrohen.",
    "<strong>Every word saved is a piece of history rescued.</strong> Here the Albanian language is kept in all its forms: standard, Gheg, Tosk, Arbëresh and Arvanitika, together with the old words that are being forgotten.",
  )}</p>
  ${searchBox({ size: "big", chips: true })}
</section>

<section class="featured" aria-label="${h("Fjalët e zgjedhura")}">
  <article class="card feature-card feature-day" data-feature="day">
    <header><span class="badge">${icon.sparkle(16)} ${t("wordOfDay")}</span><time class="feature-date"></time></header>
    <div class="card-body"><div class="skeleton"></div></div>
  </article>
  <article class="card feature-card feature-hour" data-feature="hour">
    <header><span class="badge">${icon.clock(16)} ${t("wordOfHour")}</span></header>
    <div class="card-body"><div class="skeleton"></div></div>
  </article>
  <article class="card feature-card feature-dialect" data-feature="dialect">
    <header><span class="badge">${icon.map(16)} ${bi("Gegë dhe standard", "Gheg and standard")}</span></header>
    <div class="card-body"><div class="skeleton"></div></div>
  </article>
</section>

<section class="random-band">
  <p>${bi("Doni të mësoni diçka të re?", "Want to learn something new?")}</p>
  <a class="btn btn-primary random-word" href="#">${icon.shuffle(18)} ${t("randomWord")}</a>
</section>

<section class="section dialect-browse">
  <header class="section-head"><h2>${bi("Fjalët sipas dialektit", "Words by dialect")}</h2><p class="muted">${bi("Shfletoni dhe kërkoni fjalët e çdo dialekti.", "Browse and search the words of each dialect.")}</p></header>
  <div class="dialect-cards">
    <div class="dialect-card total-card" aria-label="${h(UI_STATS)}"><span class="dc-name">${bi("Gjithsej", "In total")}</span><b>${num(stats.words)}</b><small>${bi("Fjalë në fjalor", "Words in the dictionary")}</small></div>
    <a class="dialect-card" href="${letterUrl("a")}"><span class="dc-name"><span class="dialect-dot standard"></span>${bi("Standarde", "Standard")}</span><b>${num(stats.standardWords)}</b><small>${bi("Fjalët e gjuhës standarde", "Words of the standard language")}</small></a>
    ${DIALECT_ORDER.map((d) => `<a class="dialect-card" href="${dialectUrl(d)}"><span class="dc-name"><span class="dialect-dot ${d}"></span>${t(d)}</span><b>${num(stats.dialectForms?.[d] ?? 0)}</b><small>${bi(DIALECT_INFO[d].whereSq, DIALECT_INFO[d].whereEn)}</small></a>`).join("\n    ")}
  </div>
</section>

<section class="section">
  <header class="section-head"><h2>${bi("Çfarë gjeni këtu", "What you will find")}</h2></header>
  <div class="tile-grid">
    ${featureTile(icon.book(24), bi("Kuptimet", "Meanings"), bi("Përshkrimi i çdo fjale në shqip, edhe kuptimi në anglisht, shembuj dhe shqiptimi.", "A description of every word in Albanian; also the English meaning, examples and pronunciation."), url("/fjala/zem%C3%ABr/"))}
    ${featureTile(icon.layers(24), bi("Zgjedhimi dhe lakimi", "Conjugation and declension"), bi("Të gjitha kohët e foljeve dhe rasat e emrave.", "Every verb tense and every noun case."), url("/fjala/punoj/"))}
    ${featureTile(icon.map(24), bi("Dialektet", "Dialects"), bi("Fjalët gege, toske, arbëreshe e arvanitase dhe fjalët e vjetra, të ruajtura e të lidhura me fjalën standarde.", "Gheg, Tosk, Arbëresh and Arvanitika words and old words, kept and linked to the standard word."), url("/fjala/n%C3%ABn%C3%AB/"))}
    ${featureTile(icon.code(24), bi("API falas", "Free API"), bi("JSON statik për aplikacionet tuaja, pa çelës.", "Static JSON for your apps, no key needed."), url("/api/"))}
  </div>
</section>

<section class="section">
  <header class="section-head"><h2>${bi("Shfleto sipas shkronjës", "Browse by letter")}</h2><p class="muted">${bi("Alfabeti shqip ka 36 shkronja.", "The Albanian alphabet has 36 letters.")}</p></header>
  ${letterNav("", true)}
</section>

<section class="open-cta card">
  <div>
    <h2>${bi("I hapur për të gjithë", "Open for everyone")}</h2>
    <p>${bi(
      "Të gjitha të dhënat janë falas (CC BY-SA 4.0): kërkojini këtu ose përdorini në projektet tuaja nëpërmjet API-së falas.",
      "All data is free (CC BY-SA 4.0): search it here, or use it in your own projects through the free API.",
    )}</p>
  </div>
  <div class="cta-buttons">
    <a class="btn btn-primary" href="${url("/api/")}">${icon.code(18)} API</a>
  </div>
</section>

<section class="section prose">
 <div data-ui="sq" lang="sq">
  <h2>Thesari i fjalëve shqipe</h2>
  <p>FjaloriShqip është një <b>fjalor shqip</b> falas dhe me kod të hapur, që synon të ruajë çdo fjalë të gjuhës shqipe, në çdo dialekt, që të mos humbasë asnjë. Sot ka ${num(stats.words ?? words.length)} fjalë, të gjitha me një përshkrim në shqip: fjalët e gjuhës standarde, ${num(stats.dialectForms?.gheg ?? 0)} forma gege, ${num(stats.dialectForms?.tosk ?? 0)} toske, ${num(stats.dialectForms?.arberesh ?? 0)} arbëreshe, ${num(stats.dialectForms?.arvanitika ?? 0)} arvanitase dhe fjalë të vjetra nga librat e shkruar ndër shekuj, që nga Buzuku. Ka edhe fjalët me të njëjtin kuptim, zgjedhimin ose lakimin e plotë të ${num(stats.withInflection)} fjalëve dhe, si ndihmë, kuptimin në anglisht të ${num(stats.withEnglish)} fjalëve. Ë dhe ç nuk janë të detyrueshme në kërkim.</p>
  <p>Të dhënat vijnë nga burime me licencë të hapur dhe libra në domen publik, me përshkrime të shkruara nga ne, dhe mund të ripërdoren lirisht sipas CC BY-SA 4.0, edhe nëpërmjet një <a href="${url("/api/")}">API-je JSON</a> falas për zhvilluesit. Nuk nevojitet llogari as çelës.</p>
 </div>
 <div data-ui="en" lang="en">
  <h2>A treasury of Albanian words</h2>
  <p>FjaloriShqip is a free, open-source <b>Albanian dictionary</b> that aims to keep every word of the Albanian language, in every dialect, so that none is lost. Today it has ${numEn(stats.words ?? words.length)} words, all with a description in Albanian: the words of the standard language, ${numEn(stats.dialectForms?.gheg ?? 0)} Gheg, ${numEn(stats.dialectForms?.tosk ?? 0)} Tosk, ${numEn(stats.dialectForms?.arberesh ?? 0)} Arbëresh and ${numEn(stats.dialectForms?.arvanitika ?? 0)} Arvanitika forms, and old words from books written over the centuries, back to Buzuku. It also gives words with the same meaning, the full conjugation or declension of ${numEn(stats.withInflection)} words and, as a help, the English meaning of ${numEn(stats.withEnglish)} words. You can also search in English (for example “mother” finds <a href="${wordUrl("nënë")}">nënë</a>).</p>
  <p>The data comes from openly licensed sources and public-domain books, with descriptions written by us, and is free to reuse under CC BY-SA 4.0, also through a free <a href="${url("/api/")}">JSON API</a> for developers. No account or API key is needed.</p>
 </div>
</section>`;
  return layout({
    title: "Fjalor shqip me të gjitha dialektet | FjaloriShqip",
    description: "Fjalor shqip-shqip online me të gjitha dialektet: fjala standarde bashkë me format gege, toske, arbëreshe e arvanitase, me hartë, burim dhe përshkrim në shqip. Falas.",
    body,
    active: "home",
    canonical: "/",
    headerSearch: false,
    structured: SITE_URL
      ? [
          {
            "@type": "WebSite",
            name: SITE_NAME,
            alternateName: "Fjalori shqip me të gjitha dialektet",
            url: absolute("/"),
            inLanguage: "sq",
            // lets search engines show a search box for the site
            potentialAction: {
              "@type": "SearchAction",
              target: { "@type": "EntryPoint", urlTemplate: `${absolute("/kerko/")}?q={search_term_string}` },
              "query-input": "required name=search_term_string",
            },
          },
          {
            "@type": "Organization",
            name: SITE_NAME,
            url: absolute("/"),
            logo: absolute("/icon-512.png"),
            description: "Free, open-source dictionary of the Albanian language that keeps every Albanian word in every dialect (standard, Gheg, Tosk, Arbëresh, Arvanitika and old words), each described in Albanian.",
            sameAs: [REPO_URL],
          },
        ]
      : [],
  });
}
const UI_STATS = "Fjalori sot";

// ── static info pages ────────────────────────────────────────────────────────
type SourceRef = { title: string; author: string; link: string; licence: string; licenceUrl: string; sq: string; en: string };
/** The licence list: one entry per source, in the order they matter to the dictionary. */
function sourceRefs(): SourceRef[] {
  const CC_BY_SA = "https://creativecommons.org/licenses/by-sa/4.0/";
  const CC0 = "https://creativecommons.org/publicdomain/zero/1.0/";
  const refs: SourceRef[] = [
    { title: "Wiktionary", author: "Wikimedia Foundation dhe kontribuesit e Wiktionary (përpunuar nga kaikki.org)", link: "https://en.wiktionary.org/wiki/Category:Albanian_language", licence: "CC BY-SA 4.0", licenceUrl: CC_BY_SA,
      sq: "Fjalët, kuptimet në anglisht, format e lakimit e zgjedhimit, shqiptimi, shembujt dhe format dialektore, edhe fjalë nga 18 botime të tjera gjuhësore.", en: "Headwords, English meanings, inflection tables, pronunciation, examples and dialect forms; also words from 18 other language editions." },
    { title: "Wikifjalor", author: "Wikimedia Foundation dhe kontribuesit e Wikifjalorit", link: "https://sq.wiktionary.org/", licence: "CC BY-SA 4.0", licenceUrl: CC_BY_SA,
      sq: "Fjalë, lloji i fjalës dhe gjinia nga faqet e shkruara nga komuniteti.", en: "Words, word class and gender from community-written pages." },
    { title: "Wikidata", author: "Wikimedia Foundation dhe kontribuesit e Wikidata", link: "https://www.wikidata.org/wiki/Wikidata:Lexicographical_data", licence: "CC0 1.0", licenceUrl: CC0,
      sq: "Fjalë, lloji i fjalës dhe kuptime të shkurtra.", en: "Words, word class and short meanings." },
    { title: "Albanet — WordNet shqip", author: "Ervin Ruci, Universiteti i Vlorës (Open Multilingual Wordnet)", link: "https://github.com/omwn/omw-data/tree/main/wns/als", licence: "CC BY 3.0", licenceUrl: "https://creativecommons.org/licenses/by/3.0/",
      sq: "Grupe fjalësh me të njëjtin kuptim dhe fjalë të reja.", en: "Groups of words with the same meaning and new words." },
    { title: "Fjalori drejtshkrimor shqip për Hunspell (sq_AL)", author: "Luan Kelmendi", link: "https://github.com/LibreOffice/dictionaries/tree/master/sq_AL", licence: "GPL-2.0 ose më e re", licenceUrl: "https://www.gnu.org/licenses/old-licenses/gpl-2.0.html",
      sq: "Lista e fjalëve bazë që mungonin në burimet e tjera.", en: "The word list: base words missing from the other sources." },
    { title: "Wikipedia shqip", author: "Wikimedia Foundation dhe kontribuesit e Wikipedias", link: "https://sq.wikipedia.org/", licence: "CC BY-SA 4.0", licenceUrl: CC_BY_SA,
      sq: "Vetëm numërimi i fjalëve, për të ditur sa përdoret secila fjalë. Nuk kopjohet asnjë tekst.", en: "Word counts only, to know how much each word is used. No text is copied." },
    { title: "MaCoCu — korpusi shqip i uebit 1.0", author: "Projekti MaCoCu, depoja CLARIN.SI", link: "http://hdl.handle.net/11356/1804", licence: "CC0 1.0", licenceUrl: CC0,
      sq: "Vetëm numërimi i fjalëve, për të konfirmuar se një fjalë përdoret realisht.", en: "Word counts only, to confirm that a word is really in use." },
    { title: "HPLT v2 dhe 3.0 — korpusi i pastruar shqip", author: "Projekti High Performance Language Technologies (HPLT); edhe pjesa shqipe e mC4, Allen Institute for AI (ODC-BY)", link: "https://hplt-project.org/datasets/v2.0", licence: "CC0 1.0", licenceUrl: CC0,
      sq: "Vetëm numërimi i fjalëve, për të konfirmuar se një fjalë ose një formë dialektore përdoret, prej këtyre numërimeve vijnë edhe format e rregullta gege (me punue, i lidhun, grue, kâmbë) që lidhim me fjalën standarde. Nuk kopjohet asnjë tekst.", en: "Word counts only, to confirm that a word or a dialect form is in use; these counts also give the regular Gheg forms (me punue, i lidhun, grue, kâmbë) that we link to the standard word. No text is copied." },
    { title: "EuroVoc — tezauri shumëgjuhësh i BE-së (versioni shqip)", author: "Zyra e Publikimeve e Bashkimit Evropian, © Bashkimi Evropian", link: "https://op.europa.eu/en/web/eu-vocabularies/eurovoc", licence: "Ripërdorim i lirë me përmendjen e burimit (Vendimi 2011/833/BE)", licenceUrl: "https://eur-lex.europa.eu/eli/dec/2011/833/oj",
      sq: "Vetëm disa fjalë të vetme shqip (rreth 100 terma ekonomikë, shkencorë e teknikë), të kontrolluara në korpuse dhe të përshkruara nga ne.", en: "Only some single Albanian words (about 100 economic, scientific and technical terms), checked in the corpora and described by us." },
    { title: "Uniparser: leksiku i gjuhës shqipe", author: "Maria Morozova, Alexander Rusakov dhe bashkautorë", link: "https://github.com/uniparser", licence: "MIT", licenceUrl: "https://opensource.org/license/mit",
      sq: "Fjalë të rralla e të pasura që mungonin, me klasën e fjalës dhe kuptimin anglisht, përshkrimet shqip janë tonat.", en: "Rare and rich words that were missing, with their word class and English meaning; the Albanian descriptions are our own." },
    { title: "Antonio Busetti, Vocabolario italiano-albanese (1911)", author: "Antonio Busetti", link: "http://mdz-nbn-resolving.de/urn:nbn:de:bvb:12-bsb00133737-8", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma gege, secila e lidhur me fjalën standarde.", en: "Gheg forms, each linked to its standard word." },
    { title: "Gustav Weigand, Albanesisch-deutsches Wörterbuch (1914)", author: "Prof. Gustav Weigand", link: "http://mdz-nbn-resolving.de/urn:nbn:de:bvb:12-bsb00118331-1", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma të lidhura me fjalën standarde.", en: "Forms linked to the standard word." },
    { title: "Gustav Meyer, Albanesische Studien V (1896)", author: "Prof. Gustav Meyer", link: "https://www.digitale-sammlungen.de/view/bsb11837072", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma arvanitase, secila e lidhur me fjalën standarde.", en: "Arvanitika forms, each linked to its standard word." },
    { title: "Mikel Ndreca, Fjalor shqip-serbokroatisht (Prishtinë 1972)", author: "Mikel Ndreca", link: "https://archive.org/details/fjalor-shqip-serbokroatisht-albansko-srpskohrvatski-recnik-mikel-ndreca-1972", licence: "Vetëm fjalët", licenceUrl: "https://fjalorishqip.org/rreth/",
      sq: "Vetëm fjalët. Përshkrimet janë tonat.", en: "Headwords only. The descriptions are our own." },
    { title: "Dhora, Fjalor i emrave të kafshëve në Shqipëri", author: "Dhora", link: "https://archive.org/details/FJALORIEmraveTKafshveNShqipri", licence: "Vetëm fjalët", licenceUrl: "https://fjalorishqip.org/rreth/",
      sq: "Vetëm emrat popullorë të kafshëve. Përshkrimet janë tonat.", en: "Folk animal names only. The descriptions are our own." },
    { title: "Revistat Studime Filologjike, Gjuha Shqipe dhe Gjurmime Albanologjike, listat e fjalëve të krahinave", author: "Instituti i Gjuhësisë dhe i Letërsisë, Tiranë, dhe Instituti Albanologjik, Prishtinë", link: "https://albanica.al/", licence: "Vetëm fjalët", licenceUrl: "https://fjalorishqip.org/rreth/",
      sq: "Vetëm fjalët e mbledhura nga krahinat. Përshkrimet janë tonat.", en: "Only the words collected in the regions. The descriptions are our own." },
    { title: "William Martin Leake, Researches in Greece (1814)", author: "William Martin Leake", link: "https://archive.org/details/10523524bsb", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma të vjetra toske, secila e lidhur me fjalën standarde.", en: "Old Tosk forms, each linked to its standard word." },
    { title: "Giuseppe Fiorilli, Dizionario arbëresh di lemmi, frasi e motti (2002)", author: "Giuseppe Fiorilli", link: "https://www.vatrarberesh.it/biblioteca/ebooks/dizionario.pdf", licence: "Vetëm fjalët", licenceUrl: "https://fjalorishqip.org/rreth/",
      sq: "Vetëm format arbëreshe të Ururit. Përshkrimet janë tonat.", en: "Only the Arbëresh forms of Ururi. The descriptions are our own." },
    { title: "Giuseppe Gallo, L'Arbëresh di S. Marzano", author: "Giuseppe Gallo", link: "https://comune.sanmarzano.ta.it/", licence: "Vetëm fjalët", licenceUrl: "https://fjalorishqip.org/rreth/",
      sq: "Vetëm format arbëreshe të San Marzanos. Përshkrimet janë tonat.", en: "Only the Arbëresh forms of San Marzano. The descriptions are our own." },
    { title: "Vocabolario polinomico e sociale italiano-arbëresh delle varietà molisane", author: "Mnamon", link: "https://www.mnamon.it/vocabolario-polinomico-e-sociale-italiano-arberesh/", licence: "Vetëm fjalët", licenceUrl: "https://fjalorishqip.org/rreth/",
      sq: "Vetëm format arbëreshe të Molizes. Përshkrimet janë tonat.", en: "Only the Arbëresh forms of Molise. The descriptions are our own." },
    { title: "Mario Massaro, Fjalor krahasues i të folmeve arbëreshe të Kazallveqit dhe të Qeftit (QSPA, Tiranë; botimi i parë italisht 2010)", author: "Prof. Mario Massaro", link: "https://heyzine.com/flip-book/493fcc165b.html", licence: "Vetëm fjalët, me lejen e autorit", licenceUrl: "https://fjalorishqip.org/rreth/",
      sq: "Vetëm format arbëreshe të Qeftit dhe të Kazallveqit, me lejen e autorit. Përshkrimet janë tonat.", en: "Only the Arbëresh forms of Chieuti and Casalvecchio di Puglia, with the author's permission. The descriptions are our own." },
    { title: "Gjorgji Bufli dhe Luciano Rocchi, A Historical-Etymological Dictionary of Turkisms in Albanian, 1555-1954 (Trieste 2021)", author: "Gjorgji Bufli, Prof. Luciano Rocchi", link: "https://archive.org/details/tuchisms", licence: "Vetëm fjalët", licenceUrl: "https://archive.org/details/tuchisms", sq: "Fjalë të vjetra me prejardhje turke, të shënuara si huazime. Përshkrimet janë tonat.", en: "Old words of Turkish origin, marked as loans. The descriptions are our own." },
    { title: "Iset Morina (red.), Fjalor juridik, e drejta private, publike dhe penale", author: "Iset Morina, Ardrit Gashi, Avni Puka, Nebojša Boričić, Visar Morina", link: "https://archive.org/details/fjalor-juridik-e-drejta-private-e-drejta-publike-e-drejta-penale", licence: "Vetëm fjalët", licenceUrl: "https://archive.org/details/fjalor-juridik-e-drejta-private-e-drejta-publike-e-drejta-penale", sq: "Terma juridikë shqip. Përshkrimet janë tonat.", en: "Albanian legal terms. The descriptions are our own." },
    { title: "Studime për arbëreshët dhe arvanitasit", author: "Perta, Ciccolone e Canù; Studia Linguistica Italo-Albanica; Gjurmime Albanologjike; Giuseppina Turano; Vito Matranga; Aferdita Picari; Vikipedia arbëreshe në Wikimedia Incubator", link: "https://www.ledonline.it/Il-Segno-le-Lettere/allegati/Perta-Sopravvivenze.pdf", licence: "Vetëm fjalët", licenceUrl: "https://www.ledonline.it/Il-Segno-le-Lettere/allegati/Perta-Sopravvivenze.pdf",
      sq: "Fjalë të rralla arbëreshe dhe arvanitase, secila e lidhur me fjalën standarde.", en: "Rare Arbëresh and Arvanitika words, each linked to its standard word." },
    { title: "Letërsia gege: Lahuta e Malcis, Kanuni, Cuneus Prophetarum", author: "Gjergj Fishta, Shtjefën Gjeçovi, Pjetër Bogdani, Bernardin Palaj e Donat Kurti, Ndre Mjeda, Ernest Koliqi e të tjerë", link: "https://archive.org/details/lahuta-e-malcis-gjergj-fishta-1937", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma gege të gjetura në letërsi, nga Bogdani deri te Fishta, Mjeda, Koliqi dhe këngët e kreshnikëve, secila e lexuar me dorë dhe e lidhur me fjalën standarde.", en: "Gheg forms found in literature, from Bogdani to Fishta, Mjeda, Koliqi and the Kreshnik epic songs, each read by hand and linked to its standard word." },
    { title: "Thimi Mitko, Bleta shqypëtare (1878)", author: "Thimi Mitko", link: "https://www.digitale-sammlungen.de/en/view/bsb00133799", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma toske nga këngët dhe përrallat, secila e lidhur me fjalën standarde.", en: "Tosk forms from the songs and tales, each linked to its standard word." },
    { title: "Forma të rregullta gege", author: "FjaloriShqip", link: "https://fjalorishqip.org/burimet/", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      sq: "Forma gege në -ue dhe -uem të ndërtuara me rregull nga foljet në -oj, jo të marra nga një libër. Secila e thotë këtë në faqen e vet.", en: "Gheg forms in -ue and -uem built by rule from verbs in -oj, not taken from a book. Each says so on its own page." },
    { title: "Arjeta Çuka, E folmja dhe toponimia e Martaneshit", author: "Universiteti i Tiranës, doktoratë", link: "https://unitir.edu.al/wp-content/uploads/2014/07/Doktoratura-Arjeta-Cuka-Fakulteti-i-Histori-Filologjise-Departamenti-i-Gjuhesise.pdf", licence: "Vetëm fjalët", licenceUrl: "https://unitir.edu.al/wp-content/uploads/2014/07/Doktoratura-Arjeta-Cuka-Fakulteti-i-Histori-Filologjise-Departamenti-i-Gjuhesise.pdf",
      sq: "Fjalë të së folmes së Martaneshit. Bashkë me të janë përdorur studimi i Edlira Troplinit për të folmen e Çamërisë dhe studimi i Asllan Hamitit për të folmen e Karadakut të Shkupit përshkrimi i August Kovačecit për shqipen e Zarës, artikulli i Anila Shorrit për të folmen e Konispolit dhe artikuj për Çamërinë dhe Leshnjën. Prej tyre kemi marrë vetëm fjalët.", en: "Words of the speech of Martanesh, used together with Edlira Troplini's study of the speech of Chameria and Asllan Hamiti's study of the speech of the Karadak of Skopje August Kovačec's description of the Albanian of Zadar, Anila Shorri's article on the speech of Konispol, and articles on Chameria and Leshnjë. Only the words are taken from them." },
    { title: "Orjeta Dushi, Alma Golemi dhe Aimir Osmani, studime për fjalësin e autorëve gegë", author: "Universiteti i Shkodrës, doktorata", link: "https://unishk.edu.al/fileadmin/user_upload/Doktoratura/PUBLIKIME_NGA__SHKOLLA_DOKTORALE__NE_GJUHEN_SHQIPE/Orjeta_Dushi.pdf", licence: "Vetëm fjalët", licenceUrl: "https://unishk.edu.al/fileadmin/user_upload/Doktoratura/PUBLIKIME_NGA__SHKOLLA_DOKTORALE__NE_GJUHEN_SHQIPE/Orjeta_Dushi.pdf",
      sq: "Fjalë gege nga veprat e Zef Pllumit, Ernest Koliqit, Arshi Pipës, Sami Repishtit dhe Filip Ndocajt, të gjetura përmes këtyre studimeve. Prej tyre kemi marrë vetëm fjalët.", en: "Gheg words from the works of Zef Pllumi, Ernest Koliqi, Arshi Pipa, Sami Repishti and Filip Ndocaj, found through these studies. Only the words are taken from them." },
    { title: "The Albanian Dialect Corpus", author: "Rexhep Shijaku, Ercan Canhasi", link: "https://zenodo.org/records/8349099", licence: "CC BY 4.0", licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
      sq: "Forma gege siç i shkruajnë njerëzit sot në Kosovë dhe në Maqedoninë e Veriut. Janë marrë vetëm fjalë të veçuara, secila e përdorur nga disa njerëz. Një pjesë vjen nga korpusi i hapur SHAJ i Nurce, Keci dhe Derczynski (CC BY 4.0) dhe nga fjalori GegLex i Universitetit të Cyrihut.", en: "Gheg forms as people write them today in Kosovo and North Macedonia. Only single words are taken, each used by several people. Some come from the open SHAJ corpus by Nurce, Keci and Derczynski (CC BY 4.0) and from the GegLex dictionary of the University of Zurich." },
    { title: "IE-CoR, Indo-European Cognate Relationships", author: "Paul Heggarty e të tjerë", link: "https://iecor.clld.org/", licence: "CC BY 4.0", licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
      sq: "Fjalë arbëreshe nga fshati Caraffa di Catanzaro në Kalabri. Janë lënë jashtë huazimet nga italishtja.", en: "Arbëresh words from the village of Caraffa di Catanzaro in Calabria. Loans from Italian are left out." },
    { title: "Dizionario Arbëreshë-Italiano", author: "Roberto Basile", link: "https://github.com/robertobasile1980-byte/dizionario-arbereshe-italiano", licence: "Vetëm fjalët", licenceUrl: "https://github.com/robertobasile1980-byte/dizionario-arbereshe-italiano",
      sq: "Fjalor i hapur në internet që mbledh fjalët e Horës së Arbëreshëvet dhe të Ururit. Prej tij kemi marrë vetëm fjalë vendëse, jo shpjegimet dhe jo huazimet.", en: "An open online dictionary that gathers the words of Piana degli Albanesi and Ururi. We take only native words from it, not its explanations and not the loans." },
    { title: "Libra të vjetër shqip (1860–1960)", author: "Naim Frashëri, Spiro Dine, Andon Zako Çajupi, Konstandin Kristoforidhi, Shtjefën Gjeçovi e të tjerë", link: "https://archive.org/details/bageti-dhe-bujqesia-herds-and-agriculture-naim-frasheri-classic-albanian-epic-po", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma të vjetra toske, gege dhe arbëreshe nga libra të shtypur shqip, të lexuara në Internet Archive, mes tyre «Kënka e sprasme e Balës» e Gavril Darës (1906). Merren vetëm fjalët.", en: "Old Tosk, Gheg and Arbëresh forms from printed Albanian books, read on the Internet Archive, among them Gavril Dara's “The Last Song of Bala” (1906). Only the words are taken." },
    { title: "Albanian Spoken Corpus in Kosovo 1.0", author: "CLARIN.SI", link: "http://hdl.handle.net/11356/1955", licence: "CC BY 4.0", licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
      sq: "Forma gege të folura në Kosovë, të shënuara nga fjalimi i 212 folësve të të gjitha moshave. Një pjesë vjen nga korpusi UD Gheg GPS (CC BY-SA 4.0). Janë marrë vetëm fjalë të veçuara.", en: "Gheg forms spoken in Kosovo, written down from the speech of 212 speakers of all ages. Some come from the UD Gheg GPS treebank (CC BY-SA 4.0). Only single words are taken." },
    { title: "Arvanitika Living Dictionary", author: "Living Dictionaries", link: "https://livingdictionaries.app/arvanitika", licence: "Vetëm fjalët", licenceUrl: "https://livingdictionaries.app/arvanitika",
      sq: "Fjalë arvanitase të regjistruara nga folësit në Greqi. Prej tij kemi marrë vetëm fjalë vendëse, jo përkufizimet dhe jo huazimet.", en: "Arvanitika words recorded from speakers in Greece. We take only native words from it, not its definitions and not the loans." },
    { title: "Pal Engjëlli, Formula e pagëzimit (1462)", author: "Pal Engjëlli; dorëshkrimi në Biblioteca Medicea Laurenziana, Firence", link: "https://sq.wikipedia.org/wiki/Formula_e_pag%C3%ABzimit", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Fjalia e vjetër dhe fjalët e saj, të lidhura me fjalët e sotme.", en: "The old sentence and its words, linked to today's words." },
    { title: "Arnold von Harff, Die Pilgerfahrt des Ritters Arnold von Harff (botimi 1860)", author: "Arnold von Harff; botuar nga Eberhard von Groote, Këln 1860", link: "https://archive.org/details/diepilgerfahrtd00harfgoog", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Fjalët shqipe që shënoi udhëtari, siç janë shtypur në botimin e vitit 1860, të lidhura me fjalët e sotme.", en: "The Albanian words the traveller noted, as printed in the 1860 edition, linked to today's words." },
    { title: "Gjon Buzuku, Meshari (1555)", author: "Gjon Buzuku; kopja e vetme në Bibliotekën e Vatikanit", link: "https://en.wikipedia.org/wiki/Meshari", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Vetëm në vijën kohore, ende pa fjalë të marra.", en: "On the timeline only, no words taken yet." },
    { title: "Frang Bardhi, Dictionarium latino-epiroticum (1635)", author: "Frang Bardhi", link: "https://www.digitale-sammlungen.de/view/bsb10589074", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma të vjetra gege, secila e lidhur me fjalën standarde.", en: "Old Gheg forms, each linked to its standard word." },
    { title: "Karl Reinhold, Noctes Pelasgicae (1855)", author: "Karl Reinhold", link: "http://mdz-nbn-resolving.de/urn:nbn:de:bvb:12-bsb10589078-5", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma arvanitase, secila e lidhur me fjalën standarde.", en: "Arvanitika forms, each linked to its standard word." },
    { title: "Shoqnia e Bashkimit, Fialuer i Rii i Shcypés (1908)", author: "Shoqnia e Bashkimit", link: "http://mdz-nbn-resolving.de/urn:nbn:de:bvb:12-bsb00133812-6", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma gege, secila e lidhur me fjalën standarde.", en: "Gheg forms, each linked to its standard word." },
    { title: "Dhanil Voskopojari, Eisagogiki didaskalia (1802)", author: "Dhanil Voskopojari", link: "https://wikisource.org/wiki/Index:Eisagogiki-Didaskalia.pdf", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma toske të Voskopojës, secila e lidhur me fjalën standarde.", en: "Tosk forms of Voskopojë, each linked to its standard word." },
    { title: "Xylander, Die Sprache der Albanesen (1835)", author: "Josef von Xylander", link: "https://archive.org/details/diesprachederal00xylagoog", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma toske nga fjalorthi i librit, secila e lidhur me fjalën standarde.", en: "Tosk forms from the book's vocabulary, each linked to its standard word." },
    { title: "Si e thua ti? Folësit e shqipes", author: "Vizitorët e faqes, tre njerëz të ndryshëm për çdo formë", link: "https://fjalorishqip.org/rreth/", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/", sq: "Forma dialektore të dhëna nga folësit, të kontrolluara automatikisht.", en: "Dialect forms given by speakers, checked automatically." },
    { title: "Folësit e dialekteve", author: "Folës vendas; të kontrolluara nga redaktori i FjaloriShqip", link: "https://fjalorishqip.org/rreth/", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      sq: "Fjalë që njerëzit i thonë në shtëpi e në fshat dhe rrallë i shkruajnë (p.sh. çik, cauc, rrabe në Tetovë, Gostivar e Kërçovë), me vendin ku thuhen. Emrat e folësve nuk botohen, përshkrimet janë tonat.", en: "Words people say at home and in the village but rarely write (e.g. çik, cauc, rrabe in Tetovë, Gostivar and Kërçovë), with the place where they are said. The speakers' names are not published; the descriptions are our own." },
    { title: "Albanesische Studien, vëll. 3: shtojca e fjalorit shqip-gjermanisht (1853–1854)", author: "Johann Georg von Hahn (1811–1869)", link: "https://archive.org/details/10589474bsb", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Fjalë të vjetra e krahinore gege e toske, të kthyera nga alfabeti i Hahnit në drejtshkrimin e sotëm, kuptimet të përkthyera nga gjermanishtja, përshkrimet janë tonat.", en: "Old and regional Gheg and Tosk words, converted from Hahn's alphabet to today's spelling; meanings translated from German, the descriptions are our own." },
    { title: "Etymologisches Wörterbuch der albanesischen Sprache (1891)", author: "Prof. Gustav Meyer (1850–1900)", link: "https://archive.org/details/etymologischesw00meyegoog", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Fjalët arbëreshe (Itali) dhe arvanitase (Greqi), të kthyera në drejtshkrimin e sotëm, kuptimet të përkthyera nga gjermanishtja.", en: "Arbëresh (Italy) and Arvanitika (Greece) words, converted to today's spelling; meanings translated from German." },
    { title: "Fialuur i voghel scc'ip e ltinisct (1895)", author: "Jak Jungg (1840–1927)", link: "https://archive.org/details/fialuurivoghels00junkgoog", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Format gege të Shkodrës, të kthyera në drejtshkrimin e sotëm dhe të lidhura me fjalën standarde, kuptimet të përkthyera nga italishtja.", en: "Gheg forms of Shkodër, converted to today's spelling and linked to the standard word; meanings translated from Italian." },
    { title: "Vocabolario epirotico-italiano (1875)", author: "Francesco Rossi da Montalto", link: "https://archive.org/details/rossi-vocabolario-italiano-epirotico-epirotico-italiano", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Disa forma gege, të kthyera në drejtshkrimin e sotëm dhe të lidhura me fjalën standarde, kuptimet të përkthyera nga italishtja.", en: "A few Gheg forms, converted to today's spelling and linked to the standard word; meanings translated from Italian." },
    { title: "Lexikon tis albanikis glossis (1904)", author: "Konstantin Kristoforidhi (1830–1895); skanimi: Universiteti i Vjenës (PHAIDRA)", link: "https://archive.org/details/Lexicon-tes-albanikes-glosses-PHAIDRA_o_102835", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Fjalë e forma gege e toske, të kthyera në drejtshkrimin e sotëm, kuptimet të përkthyera nga greqishtja.", en: "Gheg and Tosk words and forms, converted to today's spelling; meanings translated from Greek." },
    { title: "Fjalorth i ri – Fjalë të rralla të përdoruna në Veri të Shqipnis (1942)", author: "Dom Nikollë Gazulli (1895–1946)", link: "https://archive.org/details/id-9-fjalorth-i-ri-fjale-te-rralla-te-perdoruna-ne-veri-te-shqipnis-visaret-e-kombit", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Fjalë të rralla gege nga Veriu, me vendin ku përdoren, përshkrimet janë tonat.", en: "Rare Gheg words from the North, with where they are used; the descriptions are our own." },
    { title: "Manuel de la langue chkipe ou albanaise (1879)", author: "Auguste Dozon (1822–1890)", link: "https://archive.org/details/manueldelalangue00dozouoft", licence: "Domain publik", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      sq: "Forma toske nga fjalorthi shqip-frëngjisht, të kthyera në drejtshkrimin e sotëm, kuptimet të përkthyera nga frëngjishtja, përshkrimet janë tonat.", en: "Tosk forms from the Albanian–French vocabulary, converted to today's spelling; meanings translated from French, the descriptions are our own." },
    { title: "An Historical Albanian-English Dictionary (1948)", author: "Stuart E. Mann (1905–1986); Longmans, Green & Co. për British Council, Londër", link: "https://fsi-languages.yojik.eu/languages/DLI/Albanian/Albanian-English%20Dictionary.pdf", licence: "Vetëm fjalët dhe të dhënat për to", licenceUrl: "https://fsi-languages.yojik.eu/languages/DLI/Albanian/Albanian-English%20Dictionary.pdf",
      sq: "Vetëm fjalët dhe faktet për to, pra fjalë të vjetra, krahinore e dialektore (gege, toske, arbëreshe, arvanitase), me klasën e fjalës, dialektin dhe fjalën standarde përkatëse. Përkufizimet, shembujt dhe etimologjitë e librit nuk kopjohen, përshkrimet shqip janë tonat.", en: "Only the words and facts about them: old, regional and dialect words (Gheg, Tosk, Arbëresh, Arvanitika), with their word class, dialect and corresponding standard word. The book's definitions, examples and etymologies are not copied; the Albanian descriptions are our own." },
    { title: "Tatoeba", author: "Shoqata Tatoeba dhe kontribuesit e saj (autori i secilës fjali në shembuj/tatoeba.tsv)", link: "https://tatoeba.org/", licence: "CC BY 2.0 FR", licenceUrl: "https://creativecommons.org/licenses/by/2.0/fr/",
      sq: "Fjali shembull shqip me përkthimin anglisht, të përzgjedhura e të rishikuara një nga një.", en: "Albanian example sentences with their English translation, selected and reviewed one by one." },
    { title: "Puna e autorit", author: "Endrit Rushiti", link: "https://github.com/EndritRushiti/FjaloriShqip", licence: "CC BY-SA 4.0", licenceUrl: CC_BY_SA,
      sq: "Përshkrimet shqip të fjalëve, fjalë dhe kuptime të shtuara e të korrigjuara, kuptime të përafërta të nxjerra nga fjalë të tjera dhe lidhjet ndërmjet fjalëve.", en: "The Albanian descriptions, added and corrected words and meanings, approximate meanings worked out from other words, and the links between words." },
  ];
  return refs;
}

// ── the sources: timeline (/burimet/) and one page per source (/burimet/<slug>/) ──
type Saying = { text: string; dialect: string; region: string; std: string; meaning: string; source: string; riddle: boolean };
type StoryData = {
  story: SourceStory;
  ref?: SourceRef;
  info?: (typeof SOURCES)[SourceId];
  heads: Word[];
  forms: { form: string; dialect: Dialect; word: string }[];
  sayings: Saying[];
};
const KIND_LABEL: Record<SourceKind, [string, string]> = {
  book: ["Libër", "Book"],
  study: ["Studim dhe fjalor i sotëm", "Study and dictionary of today"],
  digital: ["Të dhëna të hapura", "Open data"],
  ours: ["Folësit dhe puna jonë", "Speakers and our own work"],
};
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"];
const storyUrl = (s: SourceStory) => url(`/burimet/${s.slug}/`);
let storyCache: StoryData[] | undefined;
function storyData(): StoryData[] {
  if (storyCache) return storyCache;
  const refs = new Map(sourceRefs().map((r) => [r.title, r]));
  const headsBy = new Map<string, Word[]>();
  const formsBy = new Map<string, StoryData["forms"]>();
  for (const w of words) {
    for (const s of w.sources ?? []) (headsBy.get(s) ?? headsBy.set(s, []).get(s)!).push(w);
    // only forms with a page of their own: a click on a form opens that form (a misspelling the editor removed is left out)
    for (const d of w.dialects ?? []) if (d.source && byWord.has(d.form)) (formsBy.get(d.source) ?? formsBy.set(d.source, []).get(d.source)!).push({ form: d.form, dialect: d.dialect, word: w.word });
  }
  const sayings: Saying[] = [];
  const sayingsFile = path.join(ROOT, "thenie", "thenie.tsv");
  if (fs.existsSync(sayingsFile))
    for (const line of fs.readFileSync(sayingsFile, "utf8").split(/\r?\n/)) {
      if (!line || line.startsWith("#")) continue;
      const c = line.split("\t");
      if (c[8] !== "po") continue; // only sayings the editor has reviewed
      sayings.push({ text: c[1], dialect: c[2], region: c[3], std: c[4], meaning: c[5], source: c[6] ?? "", riddle: c[9] === "gjëegjëzë" });
    }
  const byUse = (a: Word, b: Word) => (b.frequency ?? 0) - (a.frequency ?? 0) || compareSq(a.word, b.word);
  storyCache = SOURCE_STORIES.map((story) => {
    const seen = new Set<string>();
    const heads = story.ids.flatMap((id) => headsBy.get(id) ?? []).filter((w) => !seen.has(w.word) && seen.add(w.word)).sort(byUse);
    const fseen = new Set<string>();
    const forms = story.ids
      .flatMap((id) => formsBy.get(id) ?? [])
      .filter((f) => !fseen.has(f.form + "|" + f.word) && fseen.add(f.form + "|" + f.word))
      .sort((a, b) => compareSq(a.form, b.form));
    return {
      story,
      ref: refs.get(story.ref),
      info: SOURCES[story.ids[0]],
      heads,
      forms,
      sayings: sayings.filter((s) => story.ids.some((id) => s.source === id || s.source.startsWith(id + "-"))),
    };
  });
  return storyCache;
}
/** A few words that came from the source: dialect forms of the most used words first, else its most used words. */
function sampleWords(d: StoryData, n: number): { form: string; word: string; dialect?: Dialect }[] {
  const out: { form: string; word: string; dialect?: Dialect }[] = [];
  if (d.story.attested) return d.story.attested.slice(0, n).map((x) => ({ form: x.old, word: x.word }));
  const used = new Set<string>();
  const freq = (w: string) => byWord.get(w)?.frequency ?? 0;
  // a form that is itself a standard word (jap, na) shows nothing of the source; very short forms neither
  const isStandard = (x: string) => (byWord.get(x)?.frequency ?? 0) >= 50 || (!!byWord.get(x)?.description && !(byWord.get(x)?.dialects ?? []).length);
  for (const f of [...d.forms].sort((a, b) => freq(b.word) - freq(a.word) || compareSq(a.form, b.form))) {
    if (out.length >= n) break;
    if (used.has(f.word) || used.has(f.form) || f.form === f.word || f.form.length < 3 || /[^\p{L}̂ -]/u.test(f.form) || isStandard(f.form)) continue;
    used.add(f.word).add(f.form);
    out.push(f);
  }
  // otherwise the words that came mainly from this source: fewest other sources first
  const others = (w: Word) => (w.sources ?? []).filter((x) => x !== "ai" && x !== "editor").length;
  for (const w of [...d.heads].sort((a, b) => others(a) - others(b) || freq(b.word) - freq(a.word))) {
    if (out.length >= n) break;
    if (used.has(w.word) || !w.description || w.word.length < 4) continue;
    used.add(w.word);
    out.push({ form: w.word, word: w.word });
  }
  return out;
}
function dialectCounts(d: StoryData): [Dialect, number][] {
  const c = new Map<Dialect, number>();
  for (const f of d.forms) c.set(f.dialect, (c.get(f.dialect) ?? 0) + 1);
  return DIALECT_ORDER.filter((x) => c.get(x)).map((x) => [x, c.get(x)!]);
}
const dialectName = (x: Dialect) => bi(DIALECT_INFO[x].sq, DIALECT_INFO[x].en);
function wordChips(list: { form: string; word: string; dialect?: Dialect }[]): string {
  return list
    .map((x) => `<li><a href="${wordUrl(x.word)}" lang="sq">${x.dialect ? `<span class="dialect-dot ${x.dialect}" aria-hidden="true"></span>` : ""}<b>${h(x.form)}</b>${x.form !== x.word ? `<span class="src-std">${h(x.word)}</span>` : ""}</a></li>`)
    .join("");
}
function storyCount(d: StoryData): string {
  const parts: string[] = [];
  if (d.forms.length) parts.push(bi(`${num(d.forms.length)} forma dialektore`, `${numEn(d.forms.length)} dialect forms`));
  if (d.heads.length) parts.push(bi(`${num(d.heads.length)} fjalë`, `${numEn(d.heads.length)} words`));
  if (d.sayings.length) parts.push(bi(`${num(d.sayings.length)} thënie`, `${numEn(d.sayings.length)} sayings`));
  if (d.story.attested) parts.push(bi(`${num(d.story.attested.length)} fjalë të shënuara`, `${numEn(d.story.attested.length)} recorded words`));
  if (d.story.note && !parts.length) parts.push(bi("Ende pa fjalë", "No words yet"));
  return parts.join(" · ");
}
function storyCard(d: StoryData, timeline: boolean, side = ""): string {
  const s = d.story;
  const words6 = sampleWords(d, timeline ? 6 : 4);
  const year = s.yearLabel ?? (s.year ? String(s.year) : "");
  const inner = `
    ${timeline ? `<p class="tl-year">${h(year)}</p>` : `<p class="src-kind">${bi(...KIND_LABEL[s.kind])}</p>`}
    <h3><a href="${storyUrl(s)}">${h(s.title)}</a></h3>
    <p class="src-author">${h(s.author)}${s.life ? ` <span>(${h(s.life)})</span>` : ""}</p>
    <p class="src-about">${bi(s.about.sq, s.about.en)}</p>
    ${s.quote ? `<blockquote class="src-quote" lang="sq">${h(s.quote.text)}</blockquote>` : ""}
    ${timeline && s.bio ? `<p class="src-bio">${bi(s.bio.sq, s.bio.en)}</p>` : ""}
    ${words6.length ? `<ul class="src-words" aria-label="${h("Fjalë nga ky burim")}">${wordChips(words6)}</ul>` : ""}
    <div class="src-foot">
      <span class="src-count">${storyCount(d)}</span>
      <a class="btn btn-ghost btn-sm src-more" href="${storyUrl(s)}">${bi("Eksploro më shumë", "Explore more")} ${icon.arrowRight(14)}</a>
    </div>`;
  return timeline
    ? `<li class="tl-item${side}" data-year="${h(year)}"><span class="tl-dot" aria-hidden="true"></span><article class="tl-card">${inner}</article></li>`
    : `<li class="src-card">${inner}</li>`;
}

function sourcesPage(): string {
  const refs = sourceRefs();
  const all = storyData();
  const books = all.filter((d) => d.story.kind === "book").sort((a, b) => (a.story.year ?? 0) - (b.story.year ?? 0));
  let century = 0;
  const items = books
    .map((d, i) => {
      const c = Math.floor(((d.story.year ?? 0) - 1) / 100) + 1;
      const era = c !== century ? `<li class="tl-era" aria-hidden="true"><span>${bi(`Shekulli ${ROMAN[c]}`, `${ROMAN[c]} century`)}</span></li>` : "";
      century = c;
      return era + storyCard(d, true, i % 2 ? " tl-right" : " tl-left");
    })
    .join("\n");
  const group = (kind: SourceKind, sq: string, en: string, leadSq: string, leadEn: string) => {
    const list = all.filter((d) => d.story.kind === kind);
    return `<section class="src-group">
  <h2>${bi(sq, en)}</h2>
  <p class="muted">${bi(leadSq, leadEn)}</p>
  <ul class="src-grid">${list.map((d) => storyCard(d, false)).join("\n")}</ul>
</section>`;
  };
  const formsFromBooks = books.reduce((n, d) => n + d.forms.length, 0);
  const first = books[0]?.story.year ?? 0;
  const list = refs
    .map((r) => `<li class="ref">
  <div class="ref-main"><cite>${h(r.title)}</cite> <span class="ref-author">— ${h(r.author)}</span></div>
  <p class="ref-use">${bi(r.sq, r.en)}</p>
  <p class="ref-meta"><a href="${r.link}" rel="noopener">${h(r.link.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a> · <a href="${r.licenceUrl}" rel="license noopener">${h(r.licence)}</a></p>
</li>`)
    .join("\n");
  const body = `
${pageHead(
  t("sources"),
  bi(
    "Çdo fjalë në këtë fjalor ka një histori. Këtu janë librat, studimet dhe të dhënat nga erdhën, nga fjalori i parë i shqipes më 1635 deri te korpuset e sotme. Nga çdo burim merren vetëm fjalët dhe faktet për to, përshkrimet janë tonat.",
    "Every word in this dictionary has a story. Here are the books, studies and data it came from, from the first Albanian dictionary in 1635 to the corpora of today. From each source only the words and facts about them are taken; the descriptions are our own.",
  ),
  `${icon.book(16)} ${bi("Historia e fjalëve", "The story of the words")}`,
)}
<ul class="src-stats" aria-label="${h("Burimet në numra")}">
  <li><b>${first}</b><span>${bi("viti i shkrimit më të vjetër shqip", "year of the oldest Albanian writing")}</span></li>
  <li><b data-count="${books.length}">${books.length}</b><span>${bi("shkrime e libra në vijën kohore", "writings and books on the timeline")}</span></li>
  <li><b data-count="${all.length}">${all.length}</b><span>${bi("burime me faqen e vet", "sources with their own page")}</span></li>
  <li><b data-count="${formsFromBooks}">${num(formsFromBooks)}</b><span>${bi("forma dialektore nga librat", "dialect forms from the books")}</span></li>
</ul>
<section class="tl-section" aria-labelledby="tl-title">
  <h2 id="tl-title">${bi(`Nga ${first} deri sot`, `From ${first} to today`)}</h2>
  <p class="muted tl-note">${bi(
    "Vija kohore tregon librat nga të cilët kanë ardhur fjalët e këtij fjalori, jo të gjithë librat e shkruar ndonjëherë shqip. Gjuha shqipe është shumë më e vjetër se shkrimi i saj, dhe libra të tjerë të vjetër do të shtohen kur të marrim fjalë prej tyre.",
    "The timeline shows the books the words of this dictionary came from, not every book ever written in Albanian. The Albanian language is much older than its writing, and other old books will be added when we take words from them.",
  )}</p>
  <ol class="tl" data-tl>
    <li class="tl-rail" aria-hidden="true"><span class="tl-fill"></span></li>
${items}
  </ol>
</section>
${group("study", "Studime dhe fjalorë të sotëm", "Studies and dictionaries of today", "Doktoratura, revista dhe fjalorë të krahinave, nga ku kemi marrë vetëm fjalët.", "Doctorates, journals and regional dictionaries, from which we took only the words.")}
${group("digital", "Të dhëna të hapura dhe korpuse", "Open data and corpora", "Fjalorë të lirë dhe miliona fjalë nga uebi, që tregojnë si e shkruajnë njerëzit shqipen sot.", "Free dictionaries and millions of words from the web, which show how people write Albanian today.")}
${group("ours", "Folësit dhe puna jonë", "Speakers and our own work", "Fjalët që na dhanë folësit dhe format që i ndërtuam vetë, secila e shënuar si e tillë.", "The words speakers gave us and the forms we built ourselves, each marked as such.")}
<section class="card refs-card" id="licencat">
  <h2>${bi("Të gjitha burimet dhe licencat", "All sources and licences")}</h2>
  <ol class="refs">
${list}
  </ol>
</section>
<section class="card prose">
  <h2>${bi("Licenca", "Licence")}</h2>
  <p>${bi(
    "Të dhënat e fjalorit publikohen me licencën CC BY-SA 4.0: mund t'i përdorni lirisht, edhe për qëllime tregtare, duke përmendur FjaloriShqip dhe burimet e mësipërme. Fjalët që vijnë vetëm nga lista e Luan Kelmendit mbeten me licencën GPL-2.0 ose më të re. Kodi i faqes është me licencën AGPL-3.0 ose më të re.",
    "The dictionary data is published under CC BY-SA 4.0: you may use it freely, even commercially, crediting FjaloriShqip and the sources above. Words that come only from Luan Kelmendi's list keep the GPL-2.0-or-later licence. The website's code is licensed under AGPL-3.0-or-later.",
  )}</p>
  <p class="muted">${bi(
    "Nuk kopjohen përkufizime, shembuj apo struktura nga fjalorë me të drejta autori, si fjalorët e Akademisë së Shkencave. Fjalët vetë nuk janë pronë e askujt: çdo përshkrim dhe çdo lidhje ndërmjet fjalëve në këtë fjalor e kemi shkruar ne. Nëse mendoni se diçka këtu shkel të drejtat tuaja, na shkruani nga faqja «Rreth nesh».",
    "No definitions, examples or structure are copied from copyrighted dictionaries, such as those of the Academy of Sciences. Words themselves belong to no one: every description and every link between words in this dictionary is our own work. If you believe something here infringes your rights, write to us from the About page.",
  )}</p>
</section>`;
  return layout({ title: "Burimet — FjaloriShqip", description: "Historia e burimeve të Fjalorit të hapur të gjuhës shqipe, nga fjalori i Frang Bardhit më 1635 deri sot, me licencat e tyre.", body, active: "sources", canonical: "/burimet/" });
}

const HEADS_SHOWN = 150;
/** A source with more words than this gets one page per letter; a smaller one lists all of them on its own page. */
const SOURCE_PAGE_MAX = 1500;
type SourceItem = { form: string; word: string; dialect?: Dialect };
/** Every word that came from the source: its dialect forms (with the standard word) and its headwords, each once, in Albanian order. */
function sourceItems(d: StoryData): SourceItem[] {
  const out: SourceItem[] = [...d.forms];
  const have = new Set(d.forms.map((f) => f.form));
  for (const w of d.heads) if (!have.has(w.word)) { have.add(w.word); out.push({ form: w.word, word: w.word }); }
  return out.sort((a, b) => compareSq(a.form, b.form) || compareSq(a.word, b.word));
}
const sourceLetterPath = (d: StoryData, l: string, first: string) => (l === first ? storyUrl(d.story) : url(`/burimet/${d.story.slug}/${encodeURIComponent(l)}/`));
const letterLabel = (l: string) => (l === "#" ? "#" : l.charAt(0).toUpperCase() + l.slice(1));
/** The list of words, grouped by letter: each opens its own page (a form also shows its standard word). */
function sourceList(items: SourceItem[], withHeads: boolean): string {
  let letter = "";
  const li = items
    .map((f) => {
      const l = firstLetter(f.form);
      const head = withHeads && l !== letter ? `</ul><h3 class="src-letter">${h(letterLabel(l))}</h3><ul class="src-forms">` : "";
      letter = l;
      return `${head}<li><a href="${wordUrl(byWord.has(f.form) ? f.form : f.word)}" lang="sq">${f.dialect ? `<span class="dialect-dot ${f.dialect}" aria-hidden="true"></span>` : ""}<b>${h(f.form)}</b>${f.form !== f.word ? `<span class="src-std">${h(f.word)}</span>` : ""}</a></li>`;
    })
    .join("");
  return `<div class="src-forms-wrap"><ul class="src-forms">${li}</ul></div>`.replace(/<ul class="src-forms"><\/ul>/g, "");
}
function sourceDetailPage(d: StoryData, prev?: StoryData, next?: StoryData, letter?: string, letters: string[] = []): string {
  const s = d.story;
  const year = s.yearLabel ?? (s.year ? String(s.year) : "");
  const counts = dialectCounts(d);
  const stats = [
    d.heads.length ? `<li><b>${num(d.heads.length)}</b><span>${bi("fjalë në fjalor", "words in the dictionary")}</span></li>` : "",
    d.forms.length ? `<li><b>${num(d.forms.length)}</b><span>${bi("forma dialektore", "dialect forms")}</span></li>` : "",
    ...counts.map(([x, n]) => `<li class="by-${x}"><b>${num(n)}</b><span><span class="dialect-dot ${x}" aria-hidden="true"></span>${dialectName(x)}</span></li>`),
    d.sayings.length ? `<li><b>${num(d.sayings.length)}</b><span>${bi("thënie dhe gjëegjëza", "sayings and riddles")}</span></li>` : "",
  ].join("");
  const took = d.info
    ? `<section class="card prose src-took">
  <h2>${bi("Çfarë morëm prej tij", "What we took from it")}</h2>
  <p>${bi(d.info.usedFor.sq, d.info.usedFor.en)}</p>
  ${d.info.notUsed ? `<p class="muted">${bi(d.info.notUsed.sq, d.info.notUsed.en)}</p>` : ""}
</section>`
    : "";
  const sayings = d.sayings.length
    ? `<section class="src-section">
  <h2>${bi("Thënie nga ky libër", "Sayings from this book")}</h2>
  <ul class="src-sayings">${d.sayings
    .map((x) => `<li class="card">
    <p class="say-text" lang="sq"><span class="dialect-dot ${h(x.dialect)}" aria-hidden="true"></span>${h(x.text)}</p>
    ${x.std && x.std !== x.text ? `<p class="say-std" lang="sq">${h(x.std)}</p>` : ""}
    <p class="say-meaning muted">${x.riddle ? bi("Përgjigjja", "Answer") + " — " : ""}${h(x.meaning)}</p>
  </li>`)
    .join("")}</ul>
</section>`
    : "";
  const items = sourceItems(d);
  const onlyForms = items.length === d.forms.length;
  const first = letters[0] ?? "";
  const shown = letter ? items.filter((f) => firstLetter(f.form) === letter) : items;
  const letterNav = letter
    ? `<nav class="letters src-letters" aria-label="${h("Alfabeti")}">${letters.map((l) => `<a href="${sourceLetterPath(d, l, first)}"${l === letter ? ' aria-current="page"' : ""}><span class="l">${h(letterLabel(l))}</span></a>`).join("")}</nav>`
    : "";
  const forms = items.length
    ? `<section class="src-section" id="fjalet">
  <h2>${onlyForms ? bi("Format dialektore nga ky burim", "Dialect forms from this source") : bi("Të gjitha fjalët nga ky burim", "All the words from this source")} <span class="muted">${num(items.length)}</span></h2>
  <p class="muted">${bi("Çdo fjalë hapet në faqen e vet. Pranë një forme dialektore del fjala standarde.", "Each word opens its own page. Next to a dialect form stands the standard word.")}${letter ? " " + bi(`Këtu ${letter === "#" ? "ato që nisin me shenja të tjera" : `ato që nisin me ${letterLabel(letter)}`}, ${num(shown.length)}. Shkronjat e tjera janë më poshtë.`, `Here ${letter === "#" ? "those starting with other signs" : `those starting with ${letterLabel(letter)}`}, ${numEn(shown.length)}. The other letters are below.`) : ""}</p>
  ${letterNav}
  ${sourceList(shown, !letter)}
  ${letterNav}
</section>`
    : "";
  const headsShown = d.heads.filter((w) => w.description).slice(0, HEADS_SHOWN);
  const heads = headsShown.length && d.heads.length > d.forms.length && (!letter || letter === first)
    ? `<section class="src-section">
  <h2>${d.heads.length > HEADS_SHOWN ? bi("Disa nga fjalët", "Some of the words") : bi("Fjalët", "The words")}</h2>
  <ul class="src-heads">${headsShown
    .map((w) => `<li><a href="${wordUrl(w.word)}" lang="sq">${h(w.word)}</a> <span class="muted">${h(metaText(w.description?.text ?? "", 90))}</span></li>`)
    .join("")}</ul>
</section>`
    : "";
  const nav = (x: StoryData | undefined, dir: "prev" | "next") =>
    x
      ? `<a class="src-nav-${dir}" href="${storyUrl(x.story)}">${dir === "prev" ? icon.arrowLeft(14) : ""}<span><small>${x.story.yearLabel ?? x.story.year ?? bi(...KIND_LABEL[x.story.kind])}</small>${h(x.story.title)}</span>${dir === "next" ? icon.arrowRight(14) : ""}</a>`
      : "<span></span>";
  const body = `
<p class="src-back"><a href="${url("/burimet/")}">${icon.arrowLeft(14)} ${bi("Të gjitha burimet", "All sources")}</a></p>
<header class="page-head src-head">
  <p class="kicker">${year ? `<span class="src-year">${h(year)}</span> ` : ""}${bi(...KIND_LABEL[s.kind])}</p>
  <h1>${h(s.title)}</h1>
  <p class="src-author">${h(s.author)}${s.life ? ` <span>(${h(s.life)})</span>` : ""}</p>
  <p class="lead">${bi(s.about.sq, s.about.en)}</p>
</header>
${s.bio || s.why ? `<section class="card prose src-bio-card">
  ${s.bio ? `<h2>${bi("Rreth autorit", "About the author")}</h2><p>${bi(s.bio.sq, s.bio.en)}</p>` : ""}
  ${s.why ? `<h2>${bi("Pse ka rëndësi kjo vepër", "Why this work matters")}</h2><p>${bi(s.why.sq, s.why.en)}</p>` : ""}
  ${s.links?.length ? `<h2>${bi("Ku ta gjeni", "Where to find it")}</h2><ul class="src-bio-links">${s.links.map((x) => `<li><a href="${h(x.url)}" rel="noopener">${bi(x.label.sq, x.label.en)}</a></li>`).join("")}</ul>` : ""}
  ${s.thanks ? `<p class="src-thanks">${bi(s.thanks.sq, s.thanks.en)}</p>` : ""}
</section>` : ""}
${stats ? `<ul class="src-stats src-stats-detail">${stats}</ul>` : ""}
${s.quote ? `<section class="card src-quote-card"><blockquote class="src-quote" lang="sq">${h(s.quote.text)}</blockquote><p><b>${bi("Sot", "Today")}</b> — <span lang="sq">${h(s.quote.sq)}</span></p><p class="muted">${h(s.quote.en)}</p></section>` : ""}
${s.attested ? `<section class="src-section">
  <h2>${bi("Fjalët siç u shkruan", "The words as they were written")}</h2>
  <p class="muted">${bi("Shkrimi i vjetër, kuptimi i dhënë në origjinal dhe fjala e sotme. Çdo fjalë të çon te faqja e saj.", "The old spelling, the meaning given in the original and today's word. Each word leads to its page.")}</p>
  <table class="src-attested"><thead><tr><th>${bi("Si u shkrua", "As written")}</th><th>${bi("Kuptimi në origjinal", "Meaning in the original")}</th><th>${bi("Fjala sot", "Today's word")}</th></tr></thead><tbody>${s.attested
    .map((x) => `<tr><td lang="sq"><b>${h(x.old)}</b></td><td>${h(x.gloss)}</td><td>${byWord.has(x.word) ? `<a href="${wordUrl(x.word)}" lang="sq">${h(x.word)}</a>` : h(x.word)}</td></tr>`)
    .join("")}</tbody></table>
</section>` : ""}
${s.note ? `<section class="card card-warn"><p>${bi(s.note.sq, s.note.en)}</p></section>` : ""}
${took}
${sayings}
${forms}
${heads}
${d.ref ? `<section class="card src-link"><h2>${bi("Burimi", "The source")}</h2><p><cite>${h(d.ref.title)}</cite> — ${h(d.ref.author)}</p><p class="ref-meta"><a href="${d.ref.link}" rel="noopener">${h(d.ref.link.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a> · <a href="${d.ref.licenceUrl}" rel="license noopener">${h(d.ref.licence)}</a></p></section>` : ""}
<nav class="src-nav" aria-label="${h("Burimet e tjera")}">${nav(prev, "prev")}${nav(next, "next")}</nav>`;
  const structured =
    s.kind === "book" && !s.attested ? [{ "@type": "Book", name: s.title, author: s.author.split(/, | e /).map((name) => ({ "@type": "Person", name: name.replace(/^(?:Prof\.|Dr\.)\s+/, "") })), datePublished: s.year ? String(s.year) : undefined, inLanguage: "sq" }] : [];
  return layout({
    title: `${s.title}${letter && letter !== first ? ` — ${letterLabel(letter)}` : ""} — Burimet — FjaloriShqip`,
    description: metaText(`${s.title}${year ? ` (${year})` : ""}, ${s.author}. ${s.about.sq}`),
    body,
    active: "sources",
    canonical: letter && letter !== first ? `/burimet/${s.slug}/${encodeURIComponent(letter)}/` : `/burimet/${s.slug}/`,
    structured: letter && letter !== first ? [] : structured,
  });
}
function sourceDetailPages(): string[] {
  const all = storyData();
  const order = [
    ...all.filter((d) => d.story.kind === "book").sort((a, b) => (a.story.year ?? 0) - (b.story.year ?? 0)),
    ...all.filter((d) => d.story.kind !== "book"),
  ];
  return order.flatMap((d, i) => {
    const items = sourceItems(d);
    if (items.length <= SOURCE_PAGE_MAX) {
      write(`burimet/${d.story.slug}/index.html`, sourceDetailPage(d, order[i - 1], order[i + 1]));
      return [`/burimet/${d.story.slug}/`];
    }
    // too many for one page: the source page shows the first letter, every other letter has its own page
    const letters = [...new Set(items.map((f) => firstLetter(f.form)))];
    return letters.map((l, k) => {
      write(k ? `burimet/${d.story.slug}/${l}/index.html` : `burimet/${d.story.slug}/index.html`, sourceDetailPage(d, order[i - 1], order[i + 1], l, letters));
      return k ? `/burimet/${d.story.slug}/${encodeURIComponent(l)}/` : `/burimet/${d.story.slug}/`;
    });
  });
}

function apiPage(): string {
  const ex = words.find((w) => w.word === "punoj") ?? words[0];
  const base = SITE_URL || "https://<domain>";
  const endpoint = (path: string, sq: string, en: string) =>
    `<li><code><span class="method">GET</span> ${h(path)}</code><span>${bi(sq, en)}</span></li>`;
  const body = `
${pageHead(
  "API",
  bi(
    "Një API falas dhe e hapur për zhvilluesit: skedarë JSON statikë, pa çelës, pa regjistrim. Mund të thirren drejtpërdrejt nga shfletuesi.",
    "A free, open API for developers: static JSON files, no key, no sign-up. They can be called directly from the browser.",
  ),
  `${icon.code(16)} ${bi("Për zhvilluesit", "For developers")}`,
)}
<div class="pill-row">
  <span class="info-pill">${icon.check(16)} ${bi("Pa çelës", "No API key")}</span>
  <span class="info-pill">${icon.check(16)} ${bi("CORS i hapur", "CORS enabled")}</span>
  <span class="info-pill">${icon.check(16)} CC BY-SA 4.0</span>
</div>
<div class="stack">
<section class="card">
  <h2>${bi("Pikat fundore", "Endpoints")}</h2>
  <ul class="endpoints">
    ${endpoint("/api/v1/fjala/{fjala}.json", "Një fjalë me të gjitha të dhënat: kuptimet, format, format dialektore, burimet.", "One word with all its data: meanings, forms, dialect forms, sources.")}
    ${endpoint("/api/v1/fjalet.json", "Lista e të gjitha fjalëve.", "List of all headwords.")}
    ${endpoint("/api/v1/dialekte.json", "Format e çdo dialekti (gegë, toskë, arbërisht, arvanitisht) me fjalën standarde.", "The forms of each dialect (Gheg, Tosk, Arbëresh, Arvanitika) with the standard word.")}
    ${endpoint("/api/v1/kerko.json", "Indeksi i kërkimit: fjala, çelësi pa ë/ç, lloji, kuptimi i shkurtër.", "Search index: word, key without ë/ç, word class, short meaning.")}
    ${endpoint("/api/v1/format/{shkronja}.json", "Format e lakuara dhe dialektore → fjala bazë.", "Inflected and dialect forms → headword.")}
    ${endpoint("/api/v1/statistika.json", "Numrat e fjalorit dhe versioni i të dhënave.", "Dictionary counts and data version.")}
  </ul>
  <p class="muted small">${bi("Hapësirat në fjalë zëvendësohen me _ . Shkronjat ë dhe ç mbeten siç janë (kodohen në URL).", "Spaces in words are replaced with _ . The letters ë and ç stay as they are (URL-encoded).")}</p>
</section>
<section class="card">
  <h2>${bi("Shembull", "Example")}</h2>
  <pre class="code">fetch("${h(base)}${url(`/api/v1/fjala/${encodeURIComponent(slug(ex.word))}.json`)}")
  .then((r) => r.json())
  .then((w) => console.log(w.word, w.entries[0].senses[0].gloss));</pre>
  <details><summary>${bi("Shiko përgjigjen", "See the response")}</summary><pre class="code">${h(JSON.stringify(apiWord(ex), null, 2).slice(0, 2500))}${JSON.stringify(apiWord(ex)).length > 2500 ? "\n…" : ""}</pre></details>
</section>
<section class="card">
  <h2>${bi("Kushtet", "Terms")}</h2>
  <p>${bi(
    "Të dhënat janë me licencën CC BY-SA 4.0: përmendni \"FjaloriShqip\" dhe burimet e listuara te faqja Burimet. Ju lutemi ruani përgjigjet në memorie (cache) dhe mos bëni mijëra thirrje në sekondë.",
    "Data is CC BY-SA 4.0: credit \"FjaloriShqip\" and the sources listed on the Sources page. Please cache responses and avoid thousands of calls per second.",
  )}</p>
</section>
</div>`;
  return layout({
    title: "API — FjaloriShqip | Free Albanian dictionary API (JSON)",
    description: "API falas dhe e hapur për fjalorin shqip: skedarë JSON pa çelës. Free, open Albanian dictionary API: JSON files, no key, CORS enabled, CC BY-SA 4.0.",
    body,
    active: "api",
    canonical: "/api/",
    // Google Dataset Search
    structured: SITE_URL
      ? [
          {
            "@type": "Dataset",
            name: "FjaloriShqip — open Albanian dictionary data",
            description: `Open data for ${numEn(stats.words)} Albanian words: Albanian descriptions, English meanings, Gheg and Tosk dialect forms, inflection tables and words with the same meaning. Built from openly licensed sources (Wiktionary, Wikidata and others) and public-domain books.`,
            url: absolute("/api/"),
            inLanguage: ["sq", "en"],
            keywords: ["Albanian", "Albanian language", "dictionary", "Albanian dialects", "Gheg", "Tosk", "Arbëresh", "Arvanitika", "lexicon"],
            license: "https://creativecommons.org/licenses/by-sa/4.0/",
            isAccessibleForFree: true,
            creator: { "@type": "Organization", name: SITE_NAME, url: absolute("/") },
            distribution: [
              { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: absolute("/api/v1/fjalet.json") },
              { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: absolute("/api/v1/kerko.json") },
            ],
          },
        ]
      : [],
  });
}

/** Like bi(), for trusted texts written here that contain HTML (links, bold). */

// ── /arberesh/: speakers send their own words (src/worker/fjalet.ts) ──
/** Arbëresh villages and towns, by their Italian name, with the Arbëresh name where it is well known. */
const ARBERESH_PLACES = [
  "Piana degli Albanesi (Hora e Arbëreshëvet)", "Contessa Entellina (Kundisa)", "Santa Cristina Gela (Sëndastina)", "Lungro (Ungra)",
  "Frascineto (Frasnita)", "Civita (Çifti)", "San Demetrio Corone (Shën Mitri)", "Santa Sofia d'Epiro (Shën Sofia)", "Spezzano Albanese (Spixana)",
  "San Basile", "Acquaformosa (Firmoza)", "Firmo (Ferma)", "Plataci (Pllatëni)", "Vaccarizzo Albanese (Vakarici)", "San Giorgio Albanese",
  "San Cosmo Albanese", "Falconara Albanese (Fallkunara)", "Cerzeto", "Carfizzi (Karfici)", "Pallagorio", "San Nicola dell'Alto", "Vena di Maida",
  "Andali", "Marcedusa", "Caraffa di Catanzaro", "San Costantino Albanese", "San Paolo Albanese", "Barile (Barilli)", "Ginestra", "Maschito",
  "Greci (Katundi)", "Ururi (Ruri)", "Portocannone (Portkanuni)", "Montecilfone", "Campomarino", "Chieuti", "Casalvecchio di Puglia",
  "San Marzano di San Giuseppe (Shën Marcani)", "Villa Badessa",
];
/** One line in Albanian with the same line in Italian under it, for speakers who read Italian more easily. */
const sqIt = (sq: string, it: string) => `<span class="fj-sq">${sq}</span><span class="fj-it" lang="it">${it}</span>`;
function arbereshPage(): string {
  const card = `<fieldset class="fj-card">
      <legend><span class="fj-num">1</span> ${sqIt("Fjala", "Parola")}</legend>
      <button type="button" class="fj-remove" hidden aria-label="Hiqe këtë fjalë / Togli questa parola"><span aria-hidden="true">✕</span> ${sqIt("Hiqe", "Togli")}</button>
      <label class="fj-field"><span class="fj-label">${sqIt("Fjala jote, si e thoni ju", "La tua parola, come la dite voi")}</span>
        <input name="word" type="text" maxlength="60" autocomplete="off" autocapitalize="off" lang="sq" placeholder="p.sh. biret"></label>
      <label class="fj-field"><span class="fj-label">${sqIt("Çfarë do të thotë?", "Cosa significa?")} <small>${sqIt("në arbërisht, shqip a italisht", "in arbëresh, albanese o italiano")}</small></span>
        <input name="meaning" type="text" maxlength="300" autocomplete="off" placeholder="p.sh. si perde"></label>
      <label class="fj-field"><span class="fj-label">${sqIt("Si thuhet në shqipen standarde?", "Come si dice in albanese standard?")} <small>${sqIt("nëse e di", "se lo sai")}</small></span>
        <input name="standard" type="text" maxlength="60" autocomplete="off" lang="sq" placeholder="p.sh. humbet"></label>
      <label class="fj-field"><span class="fj-label">${sqIt("Një fjali ku e përdorni", "Una frase dove la usate")} <small>${sqIt("nëse do", "se vuoi")}</small></span>
        <input name="example" type="text" maxlength="300" autocomplete="off" lang="sq"></label>
    </fieldset>`;
  const body = `
<div class="fj-page" data-fjalet data-page="arberesh" data-dialect="arberesh">
  <header class="fj-hero">
    <p class="fj-kicker">${sqIt("Për arbëreshët e Italisë", "Per gli arbëreshë d'Italia")}</p>
    <h1>${sqIt("Na ndihmo ta mbajmë gjallë arbërishten", "Aiutaci a mantenere viva la lingua arbëreshe")}</h1>
    <p class="fj-lead">${sqIt(
      "Arbërishtja flitet në Itali prej më shumë se pesë shekujsh, por çdo vit humbasin fjalë që askush nuk i ka shkruar. Ju i dini fjalët që thoni në shtëpi, me prindërit e gjyshërit. Shkruajini këtu me kuptimin e tyre dhe ne i ruajmë përgjithmonë në fjalorin e hapur të gjuhës shqipe, që t'i gjejnë edhe fëmijët tuaj.",
      "L'arbëresh si parla in Italia da più di cinque secoli, ma ogni anno si perdono parole che nessuno ha mai scritto. Voi conoscete le parole che dite a casa, con i genitori e i nonni. Scrivetele qui con il loro significato e noi le conserveremo per sempre nel dizionario aperto della lingua albanese, perché le trovino anche i vostri figli.",
    )}</p>
    <p class="fj-lead fj-lead-small">${sqIt(
      "Çdo fjalë vlen, edhe një e vetme. Sa më shumë fjalë, aq më mirë.",
      "Ogni parola conta, anche una sola. Più parole, meglio è.",
    )}</p>
    <ol class="fj-steps">
      <li>${sqIt("Shkruaj fjalën", "Scrivi la parola")}</li>
      <li>${sqIt("Shkruaj çfarë do të thotë", "Scrivi cosa significa")}</li>
      <li>${sqIt("Shtyp «Dërgo fjalët»", "Premi «Invia le parole»")}</li>
    </ol>
  </header>
  <form class="fj-form" novalidate>
    <div class="fj-cards">${card}</div>
    <button type="button" class="fj-add"><span class="fj-plus" aria-hidden="true">＋</span>${sqIt("Shto edhe një fjalë", "Aggiungi un'altra parola")}</button>
    <fieldset class="fj-card fj-about">
      <legend>${sqIt("Nga jeni?", "Di dove siete?")} <small class="fj-optional">${sqIt("nuk është e detyrueshme", "facoltativo")}</small></legend>
      <label class="fj-field"><span class="fj-label">${sqIt("Fshati a qyteti", "Paese o città")} <small>${sqIt("nëse doni", "se volete")}</small></span>
        <input name="village" type="text" list="fj-places" maxlength="80" autocomplete="off" placeholder="p.sh. Hora e Arbëreshëvet">
        <datalist id="fj-places">${ARBERESH_PLACES.map((x) => `<option value="${h(x)}">`).join("")}</datalist></label>
      <label class="fj-field"><span class="fj-label">${sqIt("Emri juaj", "Il vostro nome")} <small>${sqIt("nëse doni t'ju falënderojmë", "se volete essere ringraziati")}</small></span>
        <input name="name" type="text" maxlength="60" autocomplete="name"></label>
      <label class="fj-check"><input name="consent" type="checkbox">
        <span>${sqIt(
          "Pranoj që këto fjalë të botohen lirisht në FjaloriShqip me licencën CC BY-SA 4.0, që t'i shohin dhe t'i përdorin të gjithë.",
          "Accetto che queste parole siano pubblicate liberamente su FjaloriShqip con la licenza CC BY-SA 4.0, perché tutti possano vederle e usarle.",
        )}</span></label>
      <input name="website" type="text" class="fj-trap" tabindex="-1" autocomplete="off" aria-hidden="true">
    </fieldset>
    <p class="fj-error" role="alert" hidden></p>
    <button type="submit" class="fj-send">${sqIt("Dërgo fjalët", "Invia le parole")}</button>
    <p class="fj-note">${sqIt(
      "Nuk nevojitet llogari as email. Çdo fjalë lexohet nga redaktori para se të hyjë në fjalor.",
      "Non servono account né email. Ogni parola viene letta dal redattore prima di entrare nel dizionario.",
    )}</p>
  </form>
  <div class="fj-done" hidden>
    <p class="fj-done-big">🎉 ${sqIt("Faleminderit shumë!", "Grazie mille!")}</p>
    <p>${sqIt("Fjalët tuaja arritën. I lexojmë dhe i shtojmë në fjalor me emrin e fshatit tuaj.", "Le vostre parole sono arrivate. Le leggiamo e le aggiungiamo al dizionario con il nome del vostro paese.")}</p>
    <button type="button" class="fj-again">${sqIt("Dërgo fjalë të tjera", "Invia altre parole")}</button>
  </div>
  <section class="fj-example">
    <h2>${sqIt("Një shembull", "Un esempio")}</h2>
    <p>${sqIt(
      "Një folës arbëresh na tregoi fjalën <b>biret</b>, që në shqipen standarde është <b>humbet</b>. Tani ajo është në fjalor, me burimin «folës vendas».",
      "Un parlante arbëresh ci ha detto la parola <b>biret</b>, che in albanese standard è <b>humbet</b>. Ora è nel dizionario, con la fonte «parlante nativo».",
    )} <a href="${wordUrl("biret")}">${sqIt("Shiko fjalën", "Vedi la parola")} →</a></p>
  </section>
</div>`;
  return layout({
    title: "Fjalët arbëreshe, na ndihmo t'i ruajmë | FjaloriShqip",
    description: "Shkruaj fjalët arbëreshe që thoni në fshatin tuaj dhe çfarë do të thonë. Scrivi le parole arbëreshe del tuo paese e cosa significano.",
    body,
    canonical: "/arberesh/",
  });
}

// ── /sugjero/: anyone suggests words of any dialect, or of the standard language (same form and endpoint as /arberesh/) ──
const SUGGEST_DIALECTS: [string, string, string][] = [
  ["standard", "Shqipe standarde", "Standard Albanian"],
  ["gheg", "Gegërisht", "Gheg"],
  ["tosk", "Toskërisht", "Tosk"],
  ["arberesh", "Arbërisht (Itali)", "Arbëresh (Italy)"],
  ["arvanitika", "Arvanitisht (Greqi)", "Arvanitika (Greece)"],
  ["unknown", "Nuk e di", "I don't know"],
];
function suggestPage(): string {
  // <option> cannot hold the language switch's spans, so each option carries both names
  const options = SUGGEST_DIALECTS.map(([v, sq, en]) => `<option value="${v}">${h(sq === en ? sq : `${sq} / ${en}`)}</option>`).join("");
  const card = `<fieldset class="fj-card">
      <legend><span class="fj-num">1</span> ${bi("Fjala", "Word")}</legend>
      <button type="button" class="fj-remove" hidden aria-label="Hiqe këtë fjalë / Remove this word"><span aria-hidden="true">✕</span> ${bi("Hiqe", "Remove")}</button>
      <label class="fj-field"><span class="fj-label">${bi("Fjala", "The word")}</span>
        <input name="word" type="text" maxlength="60" autocomplete="off" autocapitalize="off" lang="sq" placeholder="p.sh. bujari"></label>
      <label class="fj-field"><span class="fj-label">${bi("Ku thuhet kjo fjalë?", "Where is this word used?")}</span>
        <select name="dialect"><option value="">${h("Zgjidh / Choose")}</option>${options}</select></label>
      <label class="fj-field"><span class="fj-label">${bi("Çfarë do të thotë?", "What does it mean?")}</span>
        <input name="meaning" type="text" maxlength="300" autocomplete="off" placeholder="p.sh. zemërgjerësi, dhënie pa kursim"></label>
      <label class="fj-field" data-standard-field><span class="fj-label">${bi("Si thuhet në shqipen standarde?", "How is it said in standard Albanian?")} <small>${bi("nëse e di", "if you know")}</small></span>
        <input name="standard" type="text" maxlength="60" autocomplete="off" lang="sq"></label>
      <label class="fj-field"><span class="fj-label">${bi("Një fjali ku përdoret", "A sentence where it is used")} <small>${bi("nëse do", "if you like")}</small></span>
        <input name="example" type="text" maxlength="300" autocomplete="off" lang="sq"></label>
    </fieldset>`;
  const body = `
<div class="fj-page" data-fjalet data-page="sugjero">
  <header class="fj-hero">
    <p class="fj-kicker">${bi("Për të gjithë shqipfolësit", "For every Albanian speaker")}</p>
    <h1>${bi("Sugjero një fjalë", "Suggest a word")}</h1>
    <p class="fj-lead">${bi(
      "Njihni një fjalë që mungon në fjalor? Një fjalë të vjetër që e thoshin gjyshërit, një fjalë të fshatit a qytetit tuaj, apo një fjalë të gjuhës standarde? Shkruajeni këtu me kuptimin e saj dhe zgjidhni ku thuhet. Çdo fjalë e ruajtur sot është një fjalë që nuk humbet.",
      "Do you know a word that is missing from the dictionary? An old word your grandparents used, a word from your village or town, or a word of the standard language? Write it here with its meaning and choose where it is used. Every word saved today is a word that is not lost.",
    )}</p>
    <p class="fj-lead fj-lead-small">${bi("Mund të shtoni sa fjalë të doni, secilën me dialektin e vet.", "You can add as many words as you like, each with its own dialect.")}</p>
    <ol class="fj-steps">
      <li>${bi("Shkruaj fjalën", "Write the word")}</li>
      <li>${bi("Zgjidh dialektin dhe shkruaj kuptimin", "Choose the dialect and write the meaning")}</li>
      <li>${bi("Shtyp «Dërgo fjalët»", "Press “Send the words”")}</li>
    </ol>
  </header>
  <form class="fj-form" novalidate>
    <div class="fj-cards">${card}</div>
    <button type="button" class="fj-add"><span class="fj-plus" aria-hidden="true">＋</span>${bi("Shto edhe një fjalë", "Add another word")}</button>
    <fieldset class="fj-card fj-about">
      <legend>${bi("Nga jeni?", "Where are you from?")} <small class="fj-optional">${bi("nuk është e detyrueshme", "optional")}</small></legend>
      <label class="fj-field"><span class="fj-label">${bi("Fshati, qyteti ose krahina", "Village, town or region")} <small>${bi("nëse doni", "if you like")}</small></span>
        <input name="village" type="text" maxlength="80" autocomplete="off" placeholder="p.sh. Dibër, Gjakovë, Korçë"></label>
      <label class="fj-field"><span class="fj-label">${bi("Emri juaj", "Your name")} <small>${bi("nëse doni t'ju falënderojmë", "if you would like to be thanked")}</small></span>
        <input name="name" type="text" maxlength="60" autocomplete="name"></label>
      <label class="fj-check"><input name="consent" type="checkbox">
        <span>${bi(
          "Pranoj që këto fjalë të botohen lirisht në FjaloriShqip me licencën CC BY-SA 4.0, që t'i shohin dhe t'i përdorin të gjithë.",
          "I agree that these words are published freely in FjaloriShqip under the CC BY-SA 4.0 licence, for everyone to see and use.",
        )}</span></label>
      <input name="website" type="text" class="fj-trap" tabindex="-1" autocomplete="off" aria-hidden="true">
    </fieldset>
    <p class="fj-error" role="alert" hidden></p>
    <button type="submit" class="fj-send">${bi("Dërgo fjalët", "Send the words")}</button>
    <p class="fj-note">${bi(
      "Nuk nevojitet llogari as email. Çdo fjalë lexohet nga redaktori para se të hyjë në fjalor.",
      "No account or email needed. Every word is read by the editor before it goes into the dictionary.",
    )}</p>
  </form>
  <div class="fj-done" hidden>
    <p class="fj-done-big">🎉 ${bi("Faleminderit shumë!", "Thank you very much!")}</p>
    <p>${bi("Fjalët tuaja arritën. I lexojmë dhe i shtojmë në fjalor me emrin e vendit tuaj.", "Your words have arrived. We read them and add them to the dictionary with the name of your place.")}</p>
    <button type="button" class="fj-again">${bi("Dërgo fjalë të tjera", "Send more words")}</button>
  </div>
</div>`;
  return layout({
    title: "Sugjero një fjalë | FjaloriShqip",
    description: "Shtoni në fjalor një fjalë shqipe që mungon, të gjuhës standarde ose të çdo dialekti, me kuptimin e saj. Suggest a missing Albanian word, of the standard language or any dialect.",
    body,
    active: "suggest",
    canonical: "/sugjero/",
  });
}

function aboutPage(): string {
  const body = `
${pageHead(t("about"), bi("Çdo fjalë shqipe, e ruajtur për brezat që vijnë.", "Every Albanian word, kept for the generations to come."))}
<section class="card prose author-card">
  <h2>${bi("Autori", "The author")}</h2>
  <p>${biHtml(
    "FjaloriShqip është krijuar dhe zhvillohet nga <b>Endrit Rushiti</b>, si autor dhe zhvillues i projektit. Qëllimi është një vend i sigurt, i hapur dhe falas, ku ruhet çdo fjalë e gjuhës shqipe në çdo dialekt: fjalët standarde, ato gege e toske, fjalët e arbëreshëve e të arvanitasve dhe fjalët e vjetra që gjenden vetëm në libra të harruar. Çdo fjalë merr përshkrimin e vet në shqip dhe lidhet me fjalën standarde, që të mos humbasë asnjë. Kuptimi në anglisht dhe API e hapur janë ndihma shtesë për lexuesit e huaj dhe për zhvilluesit.",
    "FjaloriShqip is created and developed by <b>Endrit Rushiti</b>, as the project's author and developer. The aim is a safe, open and free place that keeps every word of the Albanian language in every dialect: the standard words, Gheg and Tosk words, the words of the Arbëresh and the Arvanitika, and old words found only in forgotten books. Every word gets its own description in Albanian and is linked to the standard word, so that none is lost. The English meanings and the open API are extra help for foreign readers and for developers.",
  )}</p>
  <p>${biHtml(
    "Fjalori ndërtohet nga burime me licencë të hapur dhe libra në domen publik, të cilat i gjeni të gjitha te faqja <a href=\"/burimet/\">Burimet</a>.",
    "The dictionary is built from openly licensed sources and public-domain books, all listed on the <a href=\"/burimet/\">Sources</a> page.",
  )}</p>
  <p>${biHtml(
    "Për ta cituar në punime shkencore përdorni DOI-n <a href=\"https://doi.org/10.5281/zenodo.24864308\" rel=\"noopener\">10.5281/zenodo.24864308</a>, që të çon gjithmonë te kopja më e re e fjalorit, e ruajtur në arkivin Zenodo.",
    "To cite it in academic work, use the DOI <a href=\"https://doi.org/10.5281/zenodo.24864308\" rel=\"noopener\">10.5281/zenodo.24864308</a>, which always leads to the latest copy of the dictionary, kept in the Zenodo archive.",
  )}</p>
  <p class="notice">${bi(
    "Ky nuk është fjalori zyrtar i Akademisë së Shkencave. Për normën zyrtare, shihni botimet e Akademisë.",
    "This is not the official dictionary of the Academy of Sciences. For the official standard, see the Academy's publications.",
  )}</p>
</section>
${SUPPORT_URL ? `<section class="card prose support-card" id="mbeshtet">
  <h2>${icon.heart(20)} ${bi("Mbështetni projektin", "Support the project")}</h2>
  <p>${bi(
    "FjaloriShqip është falas, pa reklama dhe pa llogari, dhe do të mbetet i tillë. Çdo javë shtohen fjalë të reja nga dialektet dhe nga librat e vjetër, që asnjë fjalë shqipe të mos humbasë. Nëse fjalori ju ndihmon, mund ta mbështesni këtë punë me një dhuratë sa të doni.",
    "FjaloriShqip is free, without ads and without accounts, and it will stay that way. Every week new words are added from the dialects and from old books, so that no Albanian word is lost. If the dictionary helps you, you can support this work with a gift of any size.",
  )}</p>
  <p><a class="btn btn-primary" href="${h(SUPPORT_URL)}" target="_blank" rel="noopener">${icon.heart(18)} ${bi("Mbështetni me PayPal", "Support with PayPal")}</a></p>
  <p class="muted">${bi(
    "Pagesa bëhet te faqja e PayPal-it, fjalori nuk sheh as nuk ruan të dhënat tuaja të pagesës.",
    "The payment happens on PayPal's site; the dictionary neither sees nor keeps your payment details.",
  )}</p>
</section>` : ""}
<section class="card prose contact-card" id="kontakt">
  <h2>${bi("Na kontaktoni", "Contact")}</h2>
  <p class="muted">${bi("Keni një vërejtje, një fjalë që mungon ose një ide? Shkruani këtu dhe mesazhi do t'i dërgohet autorit.", "Have a remark, a missing word or an idea? Write here and the message will be sent to the author.")}</p>
  <form class="contact-form" method="post" action="/kontakt" data-contact>
    <label>${bi("Emri", "Name")}<input name="name" autocomplete="name" maxlength="100"></label>
    <label>${bi("Email-i juaj", "Your email")}<input name="email" type="email" autocomplete="email" required maxlength="200"></label>
    <label>${bi("Mesazhi", "Message")}<textarea name="message" rows="6" required minlength="5" maxlength="5000"></textarea></label>
    <label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
    <input type="hidden" name="t" value="">
    <button type="submit" class="btn btn-primary">${bi("Dërgo mesazhin", "Send message")}</button>
    <p class="contact-status" role="status" aria-live="polite"></p>
  </form>
</section>
<section class="card prose privacy-card" id="privatesia">
  <h2>${icon.shield(20)} ${bi("Privatësia", "Privacy")}</h2>
  <p>${bi(
    "FjaloriShqip nuk ka llogari, nuk përdor cookies dhe nuk ju ndjek nga një faqe në tjetrën. Ja çfarë ndodh me të dhënat, një nga një:",
    "FjaloriShqip has no accounts, uses no cookies and does not follow you from page to page. Here is what happens with data, one by one:",
  )}</p>
  <ul>
    <li>${biHtml(
      "<b>Numri i vizitave.</b> Përdorim Cloudflare Web Analytics, që numëron vizitat pa cookies dhe pa ju njohur. Fjalori e sheh vetëm si numra të përgjithshëm (sa vizita, nga cili shtet, cilat faqe).",
      "<b>Visit counts.</b> We use Cloudflare Web Analytics, which counts visits without cookies and without identifying you. The dictionary sees only overall numbers (how many visits, from which country, which pages).",
    )}</li>
    <li>${biHtml(
      "<b>Numri i kërkimeve.</b> Kur shkruani në kutinë e kërkimit, shfletuesi juaj dërgon një sinjal pa asnjë të dhënë, një herë në ditë, që të dimë sa njerëz e përdorin fjalorin. Ajo që kërkoni nuk dërgohet. Për ta numëruar vetëm një herë, shfletuesi mban datën e sotme.",
      "<b>Search counts.</b> When you type in the search box, your browser sends a signal with no data in it, once a day, so that we know how many people use the dictionary. What you search for is not sent. To count you only once, your browser keeps today's date.",
    )}</li>
    <li>${biHtml(
      "<b>Në shfletuesin tuaj</b> ruhen vetëm zgjedhjet tuaja (gjuha, ngjyrat e faqes) dhe fjalët që keni raportuar, që butoni të mos ju pyesë dy herë. Nuk dërgohen askund dhe mund t'i fshini kur të doni.",
      "<b>In your browser</b> only your own choices are kept (language, page colours) and the words you have reported, so the button does not ask twice. They are sent nowhere and you can delete them whenever you like.",
    )}</li>
    <li>${biHtml(
      "<b>Raportet dhe sugjerimet</b> për fjalët ruhen pa emër e pa email, i dërgohen autorit çdo të hënë dhe pastaj fshihen.",
      "<b>Reports and suggestions</b> about words are kept without a name or email, sent to the author every Monday and then deleted.",
    )}</li>
    <li>${biHtml(
      "<b>Formulari i kontaktit</b> ia dërgon mesazhin tuaj autorit me email, që t'ju përgjigjet, fjalori nuk e ruan.",
      "<b>The contact form</b> sends your message to the author by email, so the author can reply; the dictionary does not keep it.",
    )}</li>
    <li>${biHtml(
      "<b>PayPal.</b> Butoni i mbështetjes ju çon te faqja e PayPal-it, pagesa dhe të dhënat e saj mbeten te PayPal-i.",
      "<b>PayPal.</b> The support button takes you to PayPal's site; the payment and its details stay with PayPal.",
    )}</li>
  </ul>
  <p class="muted">${bi(
    "Faqja shërbehet nga Cloudflare, që për siguri përpunon përkohësisht adresën IP të çdo vizitori, si çdo faqe në internet. Për çdo pyetje, na shkruani nga formulari më sipër.",
    "The site is served by Cloudflare, which briefly processes every visitor's IP address for security, as for any website. For any question, write to us using the form above.",
  )}</p>
</section>

<section class="card prose" id="kushtet">
  <h2>${icon.book(20)} ${bi("Kushtet e përdorimit", "Terms of use")}</h2>
  <ul>
    <li>${bi(
      "Fjalori jepet falas dhe ashtu siç është. Bëjmë çmos që çdo fjalë të jetë e saktë, por nuk japim garanci, prandaj për përdorime zyrtare ose ligjore kontrolloni edhe një burim tjetër.",
      "The dictionary is free and given as it is. We do our best for every word to be right, but give no guarantee, so for official or legal use check another source too.",
    )}</li>
    <li>${bi(
      "Përmbajtja mund të ripërdoret lirisht sipas licencës CC BY-SA 4.0, duke përmendur FjaloriShqip dhe duke e ndarë me të njëjtën licencë. Disa fjalë vijnë nga burime me licencë tjetër, që shënohet te faqja e fjalës.",
      "The content may be reused freely under the CC BY-SA 4.0 licence, by naming FjaloriShqip and sharing under the same licence. Some words come from sources with another licence, which is named on the word's page.",
    )}</li>
    <li>${bi(
      "API-ja është falas dhe pa çelës, pa garanci se do të jetë gjithmonë e arritshme. Ju lutemi mos e ngarkoni me shumë kërkesa njëherësh.",
      "The API is free and needs no key, with no guarantee that it will always be available. Please do not load it with many requests at once.",
    )}</li>
    <li>${bi(
      "Nëse gjeni një gabim, na e tregoni te faqja e fjalës, me «Si e thua ti?» dhe pastaj «Ka një gabim në këtë fjalë?», ose me formularin e kontaktit më sipër.",
      "If you find a mistake, tell us on the word's page, with «How do you say it?» and then «Is there a mistake in this word?», or with the contact form above.",
    )}</li>
  </ul>
</section>`;
  return layout({
    title: "Rreth nesh — FjaloriShqip | About this Albanian dictionary",
    description: "FjaloriShqip, fjalori shqip që ruan çdo fjalë në çdo dialekt, krijuar nga Endrit Rushiti. Kontaktoni autorin. The Albanian dictionary of every dialect, by Endrit Rushiti.",
    body,
    active: "about",
    canonical: "/rreth/",
  });
}


/**
 * /aplikacioni/: install the site as an app, turn on the daily notifications, subscribe to the calendar.
 * The buttons are worked by public/app.js (install prompt, push subscription through /njoftime).
 */
function appPage(): string {
  const ics = (SITE_URL || "https://fjalorishqip.org").replace(/^https?:/, "webcal:") + url("/kalendari.ics");
  const body = `
${breadcrumbs([[t("home"), url("/")], [bi("Aplikacioni", "App"), null]])}
${pageHead(bi("Aplikacioni dhe njoftimet", "App and notifications"), bi("FjaloriShqip në ekranin e telefonit, një fjalë dialektore çdo mëngjes dhe një fjalë e urtë çdo mbrëmje. Falas dhe pa llogari.", "FjaloriShqip on your phone's home screen, a dialect word every morning and a proverb every evening. Free and without an account."))}

<section class="card app-today" data-today hidden>
  <h2>${bi("Sot", "Today")}</h2>
  <div class="app-today-grid">
    <a class="app-today-item" data-today-word href="#"><span class="kicker">${bi("Fjala e ditës", "Word of the day")}</span><b></b><span class="muted"></span></a>
    <a class="app-today-item" data-today-proverb href="#"><span class="kicker">${bi("Fjala e urtë", "Proverb")}</span><b></b><span class="muted"></span></a>
  </div>
</section>

<div class="app-grid">
<section class="card prose app-card" id="instalo">
  <h2>${icon.phone(22)} ${bi("Instaloni aplikacionin", "Install the app")}</h2>
  <p>${bi("Fjalori hapet si aplikacion, nga ikona në ekranin kryesor, pa shirit adrese. Nuk zë vend dhe përditësohet vetë.", "The dictionary opens like an app, from an icon on your home screen, without the address bar. It takes no space and updates itself.")}</p>
  <p data-install-ready hidden><button type="button" class="btn btn-primary" data-install>${icon.download(18)} ${bi("Instalo FjaloriShqip", "Install FjaloriShqip")}</button></p>
  <p class="notice" data-installed hidden>${icon.check(18)} ${bi("Aplikacioni është i instaluar në këtë pajisje.", "The app is installed on this device.")}</p>
  <div data-install-help>
    <h3>${bi("iPhone dhe iPad (Safari)", "iPhone and iPad (Safari)")}</h3>
    <p>${biHtml("Prekni butonin <b>Shpërndaj</b> (katrori me shigjetë) dhe zgjidhni <b>Shto në ekranin bazë</b>.", "Tap the <b>Share</b> button (the square with an arrow) and choose <b>Add to Home Screen</b>.")}</p>
    <h3>${bi("Android (Chrome)", "Android (Chrome)")}</h3>
    <p>${biHtml("Hapni menynë <b>⋮</b> dhe zgjidhni <b>Instalo aplikacionin</b> ose <b>Shto në ekranin bazë</b>.", "Open the <b>⋮</b> menu and choose <b>Install app</b> or <b>Add to Home screen</b>.")}</p>
    <h3>${bi("Kompjuter (Chrome, Edge)", "Computer (Chrome, Edge)")}</h3>
    <p>${bi("Klikoni ikonën e instalimit në fund të shiritit të adresës.", "Click the install icon at the end of the address bar.")}</p>
  </div>
  <p class="muted small">${bi("Fjalori kërkon internet. Faqet merren gjithmonë të freskëta nga rrjeti.", "The dictionary needs the internet: pages always come fresh from the network.")}</p>
</section>

<section class="card prose app-card" id="njoftimet">
  <h2>${icon.bell(22)} ${bi("Njoftimet ditore", "Daily notifications")}</h2>
  <p>${bi("Çdo mëngjes rreth orës 8 një fjalë nga gegërishtja, toskërishtja, arbërishtja ose arvanitishtja, e shpjeguar me fjalën standarde. Çdo mbrëmje rreth orës 19 një fjalë e urtë shqipe.", "Every morning around 8 a word from Gheg, Tosk, Arbëresh or Arvanitika, explained with the standard word. Every evening around 7 pm an Albanian proverb.")}</p>
  <p><button type="button" class="btn btn-primary" data-push hidden>${icon.bell(18)} <span data-push-label>${bi("Aktivizo njoftimet", "Turn on notifications")}</span></button></p>
  <p class="contact-status" data-push-status role="status" aria-live="polite"></p>
  <p class="muted small" data-push-ios hidden>${bi("Në iPhone njoftimet funksionojnë pasi ta keni instaluar aplikacionin në ekranin bazë (iOS 16.4 ose më i ri). Hapeni nga ikona dhe aktivizojini këtu.", "On iPhone, notifications work once the app is on your home screen (iOS 16.4 or later): open it from the icon and turn them on here.")}</p>
  <p class="muted small" data-push-unsupported hidden>${bi("Ky shfletues nuk i mbështet njoftimet. Provoni Chrome, Edge, Firefox ose Safari.", "This browser does not support notifications. Try Chrome, Edge, Firefox or Safari.")}</p>
  <p class="muted small">${bi("Nuk ruhet asnjë e dhënë personale, vetëm adresa që shfletuesi krijon për njoftimet. Mund t'i çaktivizoni kur të doni, këtu ose në cilësimet e telefonit.", "No personal data is stored: only the address your browser creates for notifications. You can turn them off at any time, here or in your phone's settings.")}</p>
</section>

<section class="card prose app-card" id="kalendari">
  <h2>${icon.calendar(22)} ${bi("Kalendari", "Calendar")}</h2>
  <p>${bi("Shtoni fjalën e ditës në kalendarin tuaj. Çdo ditë shfaqet si ngjarje gjithë-ditore, me fjalën e urtë në përshkrim. Kalendari përditësohet vetë.", "Add the word of the day to your calendar: each day appears as an all-day event, with the proverb in the description. The calendar updates itself.")}</p>
  <p class="app-links">
    <a class="btn btn-primary" href="${h(ics)}">${icon.calendar(18)} ${bi("Abonohu në kalendar", "Subscribe to the calendar")}</a>
    <a class="btn btn-ghost" href="https://calendar.google.com/calendar/render?cid=${encodeURIComponent(ics)}" rel="noopener" target="_blank">Google Calendar</a>
  </p>
  <p class="muted small">${bi("Adresa e kalendarit:", "Calendar address:")} <code>${h((SITE_URL || "https://fjalorishqip.org") + url("/kalendari.ics"))}</code></p>
</section>
</div>`;
  return layout({
    title: "Aplikacioni dhe njoftimet — FjaloriShqip | Albanian dictionary app",
    description: "Instaloni FjaloriShqip në telefon, merrni çdo mëngjes fjalën e ditës nga dialektet dhe çdo mbrëmje një fjalë të urtë shqipe. Falas, pa llogari.",
    body,
    canonical: "/aplikacioni/",
  });
}

function searchPage(): string {
  const body = `
<div class="search-page">
  ${searchBox({ size: "big" })}
  <h1 class="search-title">${bi("Kërko në fjalor", "Search the dictionary")}</h1>
  <div class="search-results"></div>
</div>`;
  return layout({ title: "Kërko — FjaloriShqip", description: "Kërko në fjalorin shqip.", body, headerSearch: false, noindex: true });
}

// ── dialect pages ────────────────────────────────────────────────────────────
/** Every form of a dialect: forms listed on standard words, dialect headwords, and words used only in that dialect. */
function dialectRows(d: Dialect): { form: string; standard: string[]; own: boolean }[] {
  const rows = new Map<string, { form: string; standard: Set<string>; own: boolean }>();
  const row = (form: string) => rows.get(form) ?? rows.set(form, { form, standard: new Set(), own: false }).get(form)!;
  for (const w of words) {
    for (const x of w.dialects ?? []) if (x.dialect === d) row(x.form).standard.add(w.word);
    for (const v of w.variantOf ?? []) if (v.kind === d) row(w.word).standard.add(v.word);
    if (w.dialectOnly?.includes(d)) row(w.word).own = true;
  }
  return [...rows.values()]
    .map((r) => ({ form: r.form, standard: [...r.standard].filter((s) => s !== r.form), own: r.own }))
    .sort((a, b) => compareSq(a.form, b.form));
}

/** A dialect with more forms than this is split into one page per letter (the Gheg list was 6 MB in one page, Arbëresh 0.6 MB). */
const DIALECT_PAGE_MAX = 1000;
/** The letters of each dialect that has letter pages (filled when the pages are written, read by the sitemap). */
const dialectLetters = new Map<Dialect, string[]>();
/** The address of a dialect's letter page: the first letter is the dialect's own page. */
const dialectLetterPath = (d: Dialect, l: string, first: string) => (l === first ? `/dialekt/${DIALECT_INFO[d].slug}/` : `/dialekt/${DIALECT_INFO[d].slug}/${encodeURIComponent(l)}/`);
function dialectPage(d: Dialect, all: ReturnType<typeof dialectRows>, letter?: string, letters: string[] = []): string {
  const info = DIALECT_INFO[d];
  const rows = letter ? all.filter((r) => firstLetter(r.form) === letter) : all;
  const first = letters[0] ?? "";
  const nav = letter
    ? `<nav class="letters" aria-label="${h("Alfabeti")}">${letters.map((l) => `<a href="${url(dialectLetterPath(d, l, first))}"${l === letter ? ' aria-current="page"' : ""}><span class="l">${h(l === "#" ? "#" : l.charAt(0).toUpperCase() + l.slice(1))}</span></a>`).join("")}</nav>`
    : "";
  const L = letter && letter !== "#" ? letter.charAt(0).toUpperCase() + letter.slice(1) : "";
  const formLink = (f: string) => (byWord.has(f) ? `<a href="${wordUrl(f)}" lang="sq">${h(f)}</a>` : `<span lang="sq">${h(f)}</span>`);
  const meaningOf = (f: string) => {
    const w = byWord.get(f);
    const text = w?.description ? short(w.description.text) : w ? shortGloss(w) : "";
    return text && !text.startsWith("→") ? `<small>${h(text)}</small>` : "";
  };
  const items = rows
    .map((r) => {
      const key = [r.form, ...r.standard].map(foldKey).join(" ");
      const right = r.standard.length
        ? `<span class="dl-arrow" aria-hidden="true">→</span><span class="dl-std">${r.standard.map((s) => `<a href="${wordUrl(s)}" lang="sq">${h(s)}</a>`).join(", ")}</span>`
        : `<span class="dl-own">${bi(`fjalë ${d === "gheg" ? "gege" : d === "tosk" ? "toske" : d === "arberesh" ? "arbëreshe" : "arvanitase"}`, `${info.en} word`)}</span>${meaningOf(r.form)}`;
      return `<li data-key="${h(key)}"><span class="dl-form">${formLink(r.form)}</span>${right}</li>`;
    })
    .join("\n");
  const others = DIALECT_ORDER.filter((x) => x !== d)
    .map((x) => `<a class="chip" href="${dialectUrl(x)}"><span class="dialect-dot ${x}"></span>${t(x)}</a>`)
    .join("");
  const body = `
${pageHead(
  `<span class="dialect-dot ${d}"></span>${t(d)}`,
  bi(
    `${info.whereSq}. ${num(all.length)} forma, pranë fjalës standarde, ose fjalë që përdoren vetëm në këtë dialekt.${letter ? ` Këtu ${L ? `ato që nisin me ${L}` : "ato që nisin me shenja të tjera"}, ${num(rows.length)}.` : ""}`,
    `${info.whereEn}. ${num(all.length)} forms: next to the standard word, or words used only in this dialect.${letter ? ` Here ${L ? `those starting with ${L}` : "those starting with other signs"}, ${num(rows.length)}.` : ""}`,
  ),
  bi("Fjalët sipas dialektit", "Words by dialect"),
)}
${nav}
<div class="dialect-tools">
  <input type="search" class="dialect-filter" data-filter-list="dialect-list" placeholder="${h(`Kërko në ${info.sq.toLowerCase()}…`)}" data-placeholder-en="${h(`Search ${info.en}…`)}" aria-label="${h(`Kërko në ${info.sq.toLowerCase()} / Search ${info.en}`)}" autocomplete="off" spellcheck="false">
  <span class="dialect-count muted" data-count-for="dialect-list">${num(rows.length)}</span>
</div>
<ul class="dialect-list" id="dialect-list">
${items}
</ul>
<p class="muted dialect-empty" hidden>${bi("Asnjë formë nuk përputhet.", "No form matches.")}</p>
<section class="section">
  <header class="section-head"><h2>${bi("Dialektet e tjera", "Other dialects")}</h2></header>
  <p class="try">${others}</p>
</section>`;
  return layout({
    title: `${info.sq}${letter && letter !== first ? ` — ${L || "#"}` : ""} — fjalët dhe format | FjaloriShqip`,
    description: `${info.sq} (${info.en}), ${num(all.length)} forma dialektore pranë fjalës standarde${letter ? `, këtu ${num(rows.length)} ${L ? `me ${L}` : "të tjera"}` : ""}. ${info.whereSq}.`,
    body,
    canonical: letter ? dialectLetterPath(d, letter, first) : `/dialekt/${info.slug}/`,
  });
}

/**
 * Forms that had a page before they were folded into their word (korrigjime/forma.txt). Old links and search
 * engines still ask for them, and a missing page on the main domain is Cloudflare's plain "Not Found" (its custom
 * error pages are paid only). Each gets a tiny page that sends the visitor on. Not in the sitemaps.
 */
function movedPages(): void {
  let n = 0;
  // korrigjime/ridrejto.txt: old addresses of mistaken words (Leake's "khap" for hap), redirected only
  const lists = ["forma.txt", "ridrejto.txt"].map((f) => path.join(ROOT, "korrigjime", f)).filter((f) => fs.existsSync(f));
  for (const [file, line] of lists.flatMap((f) => fs.readFileSync(f, "utf8").split(/\r?\n/).map((l) => [f, l] as const))) {
    const [form, main] = line.split("#")[0].split("|").map((x) => x?.trim());
    if (!form || !main || form === main || byWord.has(form) || !byWord.has(main) || /[/\\:*?"<>|]/.test(form)) continue;
    const target = wordUrl(main);
    // a mistaken word is not a form of the word it now leads to
    const text = file.endsWith("ridrejto.txt") ? `Kjo faqe u zhvendos te fjala «${h(main)}».` : `«${h(form)}» është një formë e fjalës «${h(main)}».`;
    write(
      `fjala/${slug(form)}/index.html`,
      `<!doctype html><html lang="sq"><head><meta charset="utf-8"><title>${h(form)}: ${h(main)}</title><meta name="description" content="${text}"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="canonical" href="${SITE_URL}${target}"><meta http-equiv="refresh" content="0;url=${target}"></head><body><p><a href="${target}">${h(main)}</a></p></body></html>`,
    );
    n++;
  }
  console.log(`moved pages: ${n}`);
}

function notFoundPage(): string {
  const body = `
<div class="not-found">
  <p class="big-letter" aria-hidden="true">404</p>
  <h1>${t("notFound")}</h1>
  <p class="lead">${bi("Kjo faqe nuk ekziston. Provoni kërkimin:", "This page does not exist. Try searching:")}</p>
  ${searchBox({ size: "big", chips: true })}
</div>`;
  return layout({ title: "404 — FjaloriShqip", description: "Faqja nuk u gjet.", body, headerSearch: false, noindex: true });
}

/**
 * Short English meanings as search keys, so "food" finds ushqim ("food") before words that only
 * mention food. Must match normEnglish() in public/app.js.
 */
export function normEnglish(s: string): string {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/^\s*(to|a|an|the)\s+/, "")
    .replace(/[^a-z' -]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function englishKeys(glosses: string[]): string[] {
  const keys = new Set<string>();
  for (const g of glosses)
    for (const part of g.replace(/\([^)]*\)/g, " ").split(/[;,]/)) {
      const k = normEnglish(part);
      if (k.length >= 2 && k.length <= 30 && k.split(" ").length <= 3) {
        keys.add(k);
        if (SAME_AS[k]) keys.add(SAME_AS[k]);
      }
    }
  return [...keys];
}

// ── API files ────────────────────────────────────────────────────────────────
function apiWord(w: Word): object {
  return {
    ...w,
    url: SITE_URL ? `${SITE_URL}${url(`/fjala/${encodeURIComponent(slug(w.word))}/`)}` : undefined,
    licence: wordLicence(w),
    sameMeaning: w.unverified ? undefined : sameMeaning(w).map((x) => ({ word: x.word, relation: x.how })),
    attribution: w.sources.map((id) => `${SOURCES[id].name} — ${SOURCES[id].licence}`),
  };
}

// ── build ────────────────────────────────────────────────────────────────────
(() => {
  const t0 = Date.now();
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, "public"))) fs.copyFileSync(path.join(ROOT, "public", f), path.join(DIST, f));

  write("index.html", homePage());
  write("burimet/index.html", sourcesPage());
  const sourcePages = sourceDetailPages();
  console.log(`source pages: ${sourcePages.length}`);
  write("api/index.html", apiPage());
  write("rreth/index.html", aboutPage());
  write("arberesh/index.html", arbereshPage());
  write("sugjero/index.html", suggestPage());
  // the app and notifications page is not offered for now (appPage is kept for later)
  write("kerko/index.html", searchPage());
  write("404.html", notFoundPage());
  movedPages();
  // one page per dialect (forms next to the standard word), and the same data for the API
  const dialectData: Record<string, { form: string; standard: string[]; own: boolean }[]> = {};
  dialectLetters.clear();
  for (const d of DIALECT_ORDER) {
    const rows = dialectRows(d);
    dialectData[d] = rows;
    if (rows.length <= DIALECT_PAGE_MAX) { write(`dialekt/${DIALECT_INFO[d].slug}/index.html`, dialectPage(d, rows)); continue; }
    // a long list: one page per letter, the first letter on the dialect's own address
    const present = new Set(rows.map((r) => firstLetter(r.form)));
    const letters = [...ALPHABET, "#"].filter((l) => present.has(l));
    dialectLetters.set(d, letters);
    // folders with the letters themselves (ç, ë), as on the letter pages; the links encode them
    for (const l of letters) write(`dialekt/${DIALECT_INFO[d].slug}/${l === letters[0] ? "" : `${l}/`}index.html`, dialectPage(d, rows, l, letters));
  }
  write("api/v1/dialekte.json", JSON.stringify(dialectData));
  const letterCount = letterPages();

  for (const w of words) {
    write(`fjala/${slug(w.word)}/index.html`, wordPage(w));
    write(`api/v1/fjala/${slug(w.word)}.json`, JSON.stringify(apiWord(w)));
  }
  writeLidhje();

  // search index: [word, folded key, pos (sq), short English gloss, Wikipedia count,
  //                English keys of the first meaning, English keys of the other meanings, borrowed (1/0),
  //                short Albanian description]
  write(
    "api/v1/kerko.json",
    JSON.stringify(
      words.map((w) => {
        const glosses = w.entries.flatMap((e) => e.senses).filter((s) => s.lang === "en" && s.source !== "auto").map((s) => s.gloss);
        const first = englishKeys(glosses.slice(0, 1));
        const other = englishKeys(glosses.slice(1)).filter((k) => !first.includes(k));
        return [w.word, foldKey(w.word), w.entries[0] && w.entries[0].pos !== "other" ? POS_SQ[w.entries[0].pos] : "", shortGloss(w), w.frequency ?? 0, first.join("|"), other.slice(0, 6).join("|"), w.loan ? 1 : 0, w.description ? short(w.description.text) : ""];
      }),
    ),
  );
  write("api/v1/fjalet.json", JSON.stringify(words.map((w) => w.word)));
  write("api/v1/statistika.json", JSON.stringify({ ...stats, licence: "CC BY-SA 4.0; words marked unverified: GPL-2.0-or-later" }, null, 2));

  // inflected and dialect forms → headword, sharded by first folded letter (searching "punova" finds "punoj")
  const shards = new Map<string, Record<string, string[]>>();
  const addForm = (form: string, target: string) => {
    const k = foldKey(form);
    if (!k || k === foldKey(target)) return;
    const shard = shards.get(k[0]) ?? {};
    shards.set(k[0], shard);
    const list = (shard[k] ??= []);
    if (!list.includes(target) && list.length < 5) list.push(target);
  };
  for (const w of words) {
    for (const e of w.entries) for (const f of e.forms ?? []) if (!f.form.includes(" ")) addForm(f.form, w.word);
    for (const d of w.dialects ?? []) addForm(d.form, w.word);
  }
  for (const [c, shard] of shards) write(`api/v1/format/${c}.json`, JSON.stringify(shard));

  /**
   * The Gheg form shown next to a word on the home page: only the same word said the Gheg way (no inflected form,
   * no other word with the same meaning), from the most trusted source; none if no source is trusted enough.
   * A form is shown only when two sources give it, or Wiktionary or our own editing does; the most sources first,
   * then the most trusted. Dictionaries and grammars read by hand come first, then literature and the spoken corpus, then forms counted
   * in web text; forms made by rule (rregull-gege) and visitors' answers are not shown here.
   */
  const GHEG_TRUST = ["editor", "kristoforidhi-1904", "gazulli-1942", "jungg-1895", "bashkimi-1908", "mann-1948", "busetti-1911", "ndreca-1972", "en-wiktionary", "letersia-gege", "studime-dialektore", "korpus-i-folur", "korpus-dialektor", "rossi-1875", "hahn-1854", "weigand-1914", "bardhi-1635", "libra-te-vjeter", "folesit", "korpus-gege", "hplt"];
  const bestGheg = (w: Word): string | null => {
    const ok = (w.dialects ?? []).filter((d) => d.dialect === "gheg" && d.form !== w.word && GHEG_TRUST.includes(d.source ?? "") && onMap(d.form, w));
    // how many sources give each form: an old book's own spelling (qak for plak, ort for orë) stands alone,
    // the form people know is given by several sources
    const sources = new Map<string, Set<string>>();
    for (const d of ok) sources.set(d.form, (sources.get(d.form) ?? new Set()).add(d.source ?? ""));
    const best = (f: string) => Math.min(...[...sources.get(f)!].map((s) => GHEG_TRUST.indexOf(s)));
    const shown = [...sources.keys()].filter((f) => sources.get(f)!.size >= 2 || sources.get(f)!.has("editor") || sources.get(f)!.has("en-wiktionary"));
    shown.sort((a, b) => sources.get(b)!.size - sources.get(a)!.size || best(a) - best(b) || lev(standardReading(a, w), w.word) - lev(standardReading(b, w), w.word));
    return shown[0] ?? null;
  };
  // featured words for word of the day / hour: common word classes with an English meaning
  // Word of the day / hour: common, Albanian (not borrowed) words with a real meaning,
  // no dialectal, archaic or rare words (the home page should show words people know)
  const NOT_FEATURED = /archaic|obsolete|rare|dialectal|regional|Gheg|Tosk|Arbëresh|vulgar|derogatory|offensive|slang|dated|historical|colloquial|nonstandard|misspelling|Kosovo|figuratively/;
  const formOfOther = new Set<string>();
  for (const w of words) for (const e of w.entries) for (const f of e.forms ?? []) if (f.form !== w.word) formOfOther.add(f.form);
  const featured = words
    .filter((w) => {
      if (w.unverified || w.loan || w.labels || w.variantOf || w.word.includes(" ") || w.word.length < 3 || w.word.length > 12 || (w.frequency ?? 0) < FEATURED_MIN_USE) return false;
      // used as exactly this word in (carefully spelled) Wikipedia, and not a form of another word:
      // keeps out eshtë (= është without ë), duk (from duke), pashë, bëra, dhënë…
      if ((w.wikipediaCount ?? 0) < FEATURED_MIN_WIKIPEDIA || formOfOther.has(w.word)) return false;
      // the home page shows the Albanian description first, so only words that have one
      if (!w.description) return false;
      const e = w.entries.find((x) => ["noun", "verb", "adj"].includes(x.pos) && x.senses.length);
      const s = e?.senses[0];
      return !!s && s.lang === "en" && (s.source === "en-wiktionary" || (s.source === "editor" && e!.senses.some((x) => x.source === "en-wiktionary"))) && !(s.tags ?? []).some((t) => NOT_FEATURED.test(t)) && !/^(alternative|form|plural|synonym|abbreviation|diminutive|feminine|obsolete|archaic|past|participle|given|mediopassive|to have (been|become))|\bof\b.*\(/i.test(s.gloss) && !s.gloss.toLowerCase().startsWith(w.word);
    })
    .map((w) => {
      const e = w.entries.find((x) => x.senses.some((s) => s.lang === "en"))!;
      const ex = e.senses.flatMap((s) => s.examples ?? [])[0];
      const gheg = bestGheg(w);
      return [w.word, POS_SQ[e.pos], POS_EN[e.pos], e.senses.find((s) => s.lang === "en")!.gloss.slice(0, 120), gheg, ex ? ex.text : null, ex?.english ?? null, e.ipa?.[0] ?? null, w.description?.text ?? null];
    });
  write("api/v1/te-zgjedhura.json", JSON.stringify(featured));

  // ── daily notifications and calendar (public/sw.js, src/worker/push.ts, scripts/lib/daily.ts) ──
  // word of the day: a dialect form of a common standard word, explained through that word
  const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, s.lastIndexOf(" ", n - 1))}…`);
  const dialectWords = shuffled(
    words.flatMap((w) => {
      if (w.unverified || w.loan || w.variantOf || w.word.includes(" ") || !w.description || (w.frequency ?? 0) < DAILY_MIN_USE) return [];
      const forms = (w.dialects ?? []).filter((d) => {
        if (d.form.includes(" ") || d.form.length < 3 || foldKey(d.form) === foldKey(w.word)) return false;
        // a form that is also another standard word (e.g. Gheg "mal" for "mall") would mislead
        const own = byWord.get(d.form);
        return !own || !!own.variantOf?.some((v) => v.word === w.word) || !!own.dialectOnly;
      });
      if (!forms.length) return [];
      const d = forms[hash(w.word) % forms.length];
      return [{ word: w, form: d.form, dialect: d.dialect }];
    }),
    (x) => x.form,
  );
  const proverbs = shuffled(words.filter((w) => w.labels?.includes("proverb") && w.description), (w) => w.word);
  const dailyOf = (date: string): DailyDay => {
    const d = dayOf(dialectWords, date);
    const p = dayOf(proverbs, date);
    return {
      fjala: {
        titulli: `Fjala e ditës: ${d.form}`,
        teksti: clip(`${DIALECT_INFO[d.dialect].sq} për «${d.word.word}»: ${d.word.description!.text}`, 180),
        url: wordUrl(byWord.has(d.form) ? d.form : d.word.word),
      },
      fjaleUrte: { titulli: "Fjala e urtë e ditës", teksti: clip(`«${p.word.charAt(0).toUpperCase()}${p.word.slice(1)}» — ${p.description!.text}`, 180), url: wordUrl(p.word) },
    };
  };
  if (dialectWords.length && proverbs.length) {
    const start = todayInAlbania();
    // the service worker reads today's entry; a few weeks ahead covers the time until the next build
    const soon: Record<string, DailyDay> = {};
    for (let i = -2; i <= 45; i++) soon[addDays(start, i)] = dailyOf(addDays(start, i));
    write("api/v1/njoftime.json", JSON.stringify({ dite: soon }));
    const year: [string, DailyDay][] = [];
    for (let i = -7; i < 365; i++) year.push([addDays(start, i), dailyOf(addDays(start, i))]);
    write("kalendari.ics", calendar(year, SITE_URL || "https://fjalorishqip.org", new Date()));
  }
  console.log(`daily notifications: ${dialectWords.length} dialect words, ${proverbs.length} proverbs`);

  // ── search engines: sitemaps and robots.txt ──
  // every page that should be found: home, info pages, letter pages and all word pages
  const pages = ["/", "/burimet/", ...SOURCE_STORIES.map((x) => `/burimet/${x.slug}/`), "/api/", "/rreth/", "/sugjero/", "/arberesh/", ...DIALECT_ORDER.flatMap((d) => { const ls = dialectLetters.get(d); return ls ? ls.map((l) => dialectLetterPath(d, l, ls[0])) : [`/dialekt/${DIALECT_INFO[d].slug}/`]; })];
  for (const l of ALPHABET) {
    const n = Math.max(1, Math.ceil((letterCounts.get(l) ?? 0) / PAGE_SIZE));
    for (let p = 1; p <= n; p++) pages.push(`/shkronja/${encodeURIComponent(l)}/${p === 1 ? "" : `${p}/`}`);
  }
  // the most used words first: a young site gets a small crawl, and it should not go to rare words beginning with A
  // form-only pages (zemres for zemër) are left out: they say noindex
  const byUse = words.filter((w) => !formOnly(w)).sort((a, b) => (b.frequency ?? 0) - (a.frequency ?? 0) || (b.dialects?.length ?? 0) - (a.dialects?.length ?? 0) || (a.word < b.word ? -1 : 1));
  console.log(`sitemap: ${byUse.length} word pages, ${words.length - byUse.length} form-only pages left out (noindex)`);
  for (const w of byUse) pages.push(`/fjala/${encodeURIComponent(slug(w.word))}/`);
  const SITEMAP_SIZE = 10_000; // the limit is 50,000 URLs per file; smaller files are quicker to fetch
  const sitemapCount = Math.ceil(pages.length / SITEMAP_SIZE);
  if (SITE_URL) {
    const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    for (let i = 0; i < sitemapCount; i++) {
      const urls = pages.slice(i * SITEMAP_SIZE, (i + 1) * SITEMAP_SIZE).map((p) => `<url><loc>${xml(absolute(p))}</loc></url>`);
      write(`sitemap-${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);
    }
    const files = Array.from({ length: sitemapCount }, (_, i) => `<sitemap><loc>${xml(absolute(`/sitemap-${i + 1}.xml`))}</loc></sitemap>`);
    write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files.join("\n")}\n</sitemapindex>\n`);
  }
  // /hap and /njoftime are the app's counter and subscription addresses (src/worker/push.ts), not pages
  write("robots.txt", ["User-agent: *", "Allow: /", "Disallow: /hap", "Disallow: /njoftime", "Disallow: /si-e-thua", "Disallow: /api/v1/", ...(SITE_URL ? ["", `Sitemap: ${absolute("/sitemap.xml")}`] : []), ""].join("\n"));

  // llms.txt (https://llmstxt.org): a short guide for AI assistants and tools on what the site is and how to use it
  if (SITE_URL) {
    const described = words.filter((w) => w.description).length;
    write(
      "llms.txt",
      [
        "# FjaloriShqip",
        "",
        `> FjaloriShqip (${absolute("/")}) is a free, open-source dictionary of the Albanian language (fjalor i hapur i gjuhës shqipe) whose aim is to keep every Albanian word in every dialect: standard Albanian, Gheg, Tosk, Arbëresh (Italy), Arvanitika (Greece) and old words from books written over the centuries, back to Buzuku (1555). It has ${numEn(stats.words)} Albanian words: ${numEn(described)} with a description in Albanian, ${numEn(stats.withEnglish)} also with an English meaning, words with the same meaning, and conjugation or declension tables for ${numEn(stats.withInflection)} words. It is built from openly licensed sources (Wiktionary, Wikidata and others) and public-domain books. All data is CC BY-SA 4.0 and available through a free JSON API without a key.`,
        "",
        "Good for: the meaning of an Albanian word explained in Albanian, dialect and old words (Gheg, Tosk, Arbëresh, Arvanitika) and their standard equivalents, verb conjugation and noun declension, English meanings of Albanian words, and open Albanian language data for software.",
        "",
        "## Pages",
        "",
        `- [Word page](${absolute("/fjala/")}{word}/): one page per word, e.g. ${absolute("/fjala/n%C3%ABn%C3%AB/")} (nënë, "mother"); spaces in a word become "_"`,
        `- [Search](${absolute("/kerko/")}?q={query}): search in Albanian or English; ë and ç are optional`,
        `- [Browse by letter](${absolute("/shkronja/a/")}): all words, in Albanian alphabetical order (36 letters)`,
        `- [Sources and licences](${absolute("/burimet/")})`,
        `- [About](${absolute("/rreth/")})`,
        "",
        "## API (JSON, free, no key, CORS enabled)",
        "",
        `- [One word](${absolute("/api/v1/fjala/{word}.json")}): meanings, forms, dialect forms, same-meaning words, sources and licence`,
        `- [All words](${absolute("/api/v1/fjalet.json")}): list of every headword`,
        `- [Dialects](${absolute("/api/v1/dialekte.json")}): Gheg, Tosk, Arbëresh (Italy) and Arvanitika (Greece) forms with their standard word; pages: ${DIALECT_ORDER.map((d) => absolute(`/dialekt/${DIALECT_INFO[d].slug}/`)).join(", ")}`,
        `- [Search index](${absolute("/api/v1/kerko.json")}): word, part of speech, short English meaning, short Albanian description`,
        `- [Statistics](${absolute("/api/v1/statistika.json")})`,
        `- [API documentation](${absolute("/api/")})`,
        "",
        "## Optional",
        "",
        `- [Source code](${REPO_URL}): the build scripts and data pipeline (AGPL-3.0-or-later licence)`,
        "- This is not the official dictionary of the Academy of Sciences of Albania; for the official standard, see the Academy's publications.",
        "",
      ].join("\n"),
    );
  }

  // web app manifest: name, colours and icon when the site is added to a phone's home screen
  write(
    "site.webmanifest",
    JSON.stringify(
      {
        name: "FjaloriShqip — Fjalori shqip me të gjitha dialektet",
        short_name: "FjaloriShqip",
        lang: "sq",
        id: url("/"),
        // through the Worker's open counter, so openings from the home-screen icon are counted (src/worker/push.ts)
        start_url: url("/hap?burim=app"),
        scope: url("/"),
        display: "standalone",
        background_color: "#fbf8f4",
        theme_color: "#c8102e",
        description: "Fjalori shqip me të gjitha dialektet: çdo fjalë shqipe në çdo dialekt, me përshkrimin në shqip, dhe fjala e ditës.",
        shortcuts: [
          { name: "Kërko", url: url("/kerko/") },
        ],
        icons: [
          { src: url("/icon-192.png"), sizes: "192x192", type: "image/png", purpose: "any" },
          { src: asset("icon-512.png"), sizes: "512x512", type: "image/png", purpose: "any" },
          { src: asset("favicon.svg"), sizes: "any", type: "image/svg+xml" },
        ],
      },
      null,
      2,
    ),
  );

  console.log(`built ${words.length} word pages, ${letterCount} letter pages, ${shards.size} form shards, ${featured.length} featured words in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
})();
