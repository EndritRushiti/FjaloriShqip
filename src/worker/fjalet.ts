/**
 * "Fjalët tona" on /arberesh/: speakers send several of their words at once, each with what it means or the standard
 * Albanian word it stands for, and the village where they say it.
 *
 *   POST /fjalet  (JSON) → stores the list privately and emails it to the editor for review
 *
 * Nothing goes on the site by itself: the editor reads each list, and accepted words go to dialekte/folesit.tsv with
 * the village and the source "folës vendas". A name is optional and only used to thank the speaker when they ask for
 * it. The connection's address is never stored.
 *
 * Free-plan limits: MAX_PER_WEEK lists a week and MAX_PER_DAY for one connection, each two R2 writes.
 * Spam protection as for the other forms: a hidden field, a minimum time on the page, length limits.
 */
import type { EmailSender } from "./contact.js";
import { FROM } from "./contact.js";
import type { ReportBucket } from "./report.js";
import { weekOf } from "./report.js";

export const DIALECTS = ["arberesh", "arvanitika", "gheg", "tosk"] as const;
export const MAX_WORDS = 30;
export const MAX_PER_WEEK = 1000;
export const MAX_PER_DAY = 10;
const MIN_SECONDS = 3;

export interface Row {
  word: string;
  meaning: string;
  standard: string;
  example: string;
}
export interface WordList {
  dialect: (typeof DIALECTS)[number];
  village: string;
  name: string;
  rows: Row[];
}

const clean = (v: unknown, max: number) => String(v ?? "").normalize("NFC").replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Checks a submitted list; returns it or the reason it was refused. */
export function readList(body: unknown, now = Date.now()): WordList | { error: string } {
  if (!body || typeof body !== "object") return { error: "form" };
  const b = body as Record<string, unknown>;
  if (clean(b.website, 100)) return { error: "spam" };
  const opened = Number(b.t);
  if (!opened || now - opened < MIN_SECONDS * 1000) return { error: "too-fast" };
  if (b.consent !== true) return { error: "consent" };
  const dialect = clean(b.dialect, 20) as WordList["dialect"];
  if (!DIALECTS.includes(dialect)) return { error: "dialect" };
  const raw = Array.isArray(b.rows) ? b.rows.slice(0, MAX_WORDS) : [];
  const rows: Row[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const x = r as Record<string, unknown>;
    const row = { word: clean(x.word, 60), meaning: clean(x.meaning, 300), standard: clean(x.standard, 60), example: clean(x.example, 300) };
    if (!row.word) continue;
    if (!row.meaning && !row.standard) return { error: "meaning" };
    rows.push(row);
  }
  if (!rows.length) return { error: "rows" };
  return { dialect, village: clean(b.village, 80), name: clean(b.name, 60), rows };
}

const b64 = (s: string) => {
  let bin = "";
  for (const c of new TextEncoder().encode(s)) bin += String.fromCharCode(c);
  return btoa(bin);
};
const headerText = (s: string) => `=?UTF-8?B?${b64(s.replace(/[\r\n]+/g, " "))}?=`;

/** The review email: one block per word, ready to copy into dialekte/folesit.tsv. */
export function reviewMail(l: WordList, to: string, id: string, now = new Date()): string {
  const lines = l.rows.map((r, i) =>
    [`${i + 1}. ${r.word}`, r.standard && `   në standard: ${r.standard}`, r.meaning && `   kuptimi: ${r.meaning}`, r.example && `   shembull: ${r.example}`].filter(Boolean).join("\n"),
  );
  const body = [
    `${l.rows.length} fjalë ${l.dialect === "arberesh" ? "arbëreshe" : l.dialect}, nga ${l.village || "(fshat pa emër)"}${l.name ? `, dërguar nga ${l.name}` : ""}.`,
    "",
    ...lines,
    "",
    "—",
    `Dërguar nga faqja fjalorishqip.org/arberesh/ (ruajtur si ${id}). Asgjë nuk del në fjalor pa u parë.`,
  ].join("\n");
  return [
    `From: ${headerText("FjaloriShqip")} <${FROM}>`,
    `To: <${to}>`,
    `Subject: ${headerText(`Fjalë arbëreshe: ${l.rows.length} fjalë nga ${l.village || "një folës"}`)}`,
    `Date: ${now.toUTCString()}`,
    `Message-ID: <${now.getTime()}.${Math.random().toString(36).slice(2)}@fjalorishqip.org>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(body).replace(/.{76}/g, "$&\r\n"),
  ].join("\r\n");
}

async function sha(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

/** Handles POST /fjalet (sent by the page's script as JSON; answers JSON). */
export async function handleWords(
  request: Request,
  bucket: ReportBucket | undefined,
  sender: EmailSender | undefined,
  to: string | undefined,
  now = new Date(),
): Promise<Response> {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "form" }, 400);
  }
  const l = readList(body, now.getTime());
  if ("error" in l) return l.error === "spam" ? json({ ok: true }) : json({ ok: false, error: l.error }, 400); // robots are told it worked
  if (!bucket) return json({ ok: false, error: "unavailable" }, 400);

  const week = `f-numri/${weekOf(now)}`;
  const weekCount = Number((await (await bucket.get(week))?.text()) ?? 0);
  if (weekCount >= MAX_PER_WEEK) return json({ ok: false, error: "full" }, 400);
  const salt = (await (await bucket.get("d-krip"))?.text()) ?? "";
  const person = (await sha(`${salt}|${request.headers.get("CF-Connecting-IP") ?? ""}`)).slice(0, 16);
  const day = `f-dita/${now.toISOString().slice(0, 10)}/${person}`;
  const dayCount = Number((await (await bucket.get(day))?.text()) ?? 0);
  if (dayCount >= MAX_PER_DAY) return json({ ok: false, error: "full" }, 400);

  const id = `fjalet/${now.toISOString().slice(0, 10)}/${now.getTime()}-${person.slice(0, 6)}.json`;
  await bucket.put(id, JSON.stringify({ ...l, at: now.toISOString() }));
  await bucket.put(week, String(weekCount + 1));
  await bucket.put(day, String(dayCount + 1));
  if (sender && to) {
    try {
      const { EmailMessage } = (await import("cloudflare:email")) as { EmailMessage: new (from: string, to: string, raw: string) => unknown };
      await sender.send(new EmailMessage(FROM, to, reviewMail(l, to, id, now)));
    } catch {
      // the list is stored; the email is only a convenience
    }
  }
  return json({ ok: true, words: l.rows.length });
}
