/**
 * The shared files of the word family cards and maps (scripts/build-site.ts relatedSlot): dist/lidhje/0a3.json.
 * The file a word is in depends only on the word, so a word page's link to it never changes.
 */
export const LIDHJE_SHARDS = 4096;

/** The file of a word: FNV-1a of the word (NFC), mixed (MurmurHash3's finalizer) so that similar words spread, three hex digits. */
export function lidhjeShard(word: string): string {
  let x = 0x811c9dc5;
  for (const ch of word.normalize("NFC")) {
    x ^= ch.codePointAt(0)!;
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return (x % LIDHJE_SHARDS).toString(16).padStart(3, "0");
}
