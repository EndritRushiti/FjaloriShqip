# Data licence

Copyright © 2026 Endrit Rushiti and FjaloriShqip contributors.
The selection, checking, linking and descriptions of the dictionary, and the database as a whole, are the work of the project.

The **code** in this repository is licensed under the GNU Affero General Public License v3.0 or later (see `LICENSE`).

The **dictionary data** (everything under `data/`, and the generated `dist/api/` files)
is published under **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**:
https://creativecommons.org/licenses/by-sa/4.0/

**Exception:** headwords marked `"unverified": true` come only from the Albanian Hunspell
spell-checking list by Luan Kelmendi. They keep that list's licence, **GPL-2.0-or-later**:
https://www.gnu.org/licenses/old-licenses/gpl-2.0.html
Each of these words says so in its `licence` field in the API and on its page. They are kept
as separate records: no Hunspell data is merged into the CC BY-SA entries.

It is built from:

| Source | Licence | What is used |
|---|---|---|
| Wiktionary (English edition), Albanian entries, via kaikki.org | CC BY-SA 4.0 / GFDL | headwords, English meanings, inflection tables, IPA, examples, etymology, Gheg/Tosk forms |
| Wikidata Lexemes (Albanian) | CC0 1.0 | headwords, word class, short glosses |
| Wikifjalor (Albanian Wiktionary), community-written pages only | CC BY-SA 4.0 | headword, part of speech, gender |
| Hunspell sq_AL spell-checking list (Luan Kelmendi, shipped with LibreOffice) | GPL-2.0-or-later | additional headwords only (no meanings), marked unverified |
| Albanian Wikipedia (articles dump) | CC BY-SA 4.0 | word counts only (`derived/frekuenca-wikipedia.json`); no text |
| Wiktionary in 18 other language editions (French, German, Russian, Polish, Greek, Italian…), via kaikki.org | CC BY-SA 4.0 | Albanian entries and translations into Albanian (`derived/wiktionary-*-sq.json`); English Wiktionary translation tables give the English meaning |
| Albanet, the Albanian WordNet (Ervin Ruci), via the Open Multilingual Wordnet | CC BY 3.0 | words and same-meaning groups, with English words from Princeton WordNet 3.0 (WordNet licence); **its Albanian definitions are not used** |
| MaCoCu Albanian web corpus 1.0 (CLARIN.SI 11356/1804) | CC0 1.0 | word counts only (`derived/frekuenca-macocu.json`); no text |
| Tatoeba | CC BY 2.0 FR | example sentences with their English translation (author of each in `shembuj/tatoeba.tsv`) |
| HPLT v2 Albanian web corpus | CC0 1.0 | word counts only; no text |
| EuroVoc, Albanian version (Publications Office of the EU) | reuse with acknowledgement, Decision 2011/833/EU | about 100 single-word terms; not its structure or translations |
| Hahn 1854, Dozon 1879, Meyer 1891, Rossi 1875, Jungg 1895, Kristoforidhi 1904, Gazulli 1942 (`dialekte/*.tsv`) | public domain | old, regional and dialect words and their meanings, converted to today's spelling |
| Stuart E. Mann, An Historical Albanian-English Dictionary, 1948 (`dialekte/mann-1948.tsv`) | words and facts only | words, word class, dialect labels and standard word; no definitions, examples or etymologies |

Pages of Wikifjalor that reproduce the layout of the Academy of Sciences' dictionary (FGJSSH) are excluded
entirely, including their word list, because they appear to be copied from a copyrighted work.

Every Albanian description (`pershkrime/pershkrime.tsv`) is written by the project; no definitions, examples or structure are copied from copyrighted dictionaries.

## How to credit

When you reuse the data, in whole or in part (words, descriptions, dialect forms, links between words):

1. Name **FjaloriShqip** and link to **https://fjalorishqip.org** (or to the word's own page) wherever the data is shown,
   for example: *Source: FjaloriShqip (fjalorishqip.org), CC BY-SA 4.0*.
2. Say if you changed the data.
3. Share your work under **CC BY-SA 4.0**, and under GPL-2.0-or-later for any of the unverified Hunspell words you include.
4. Do not suggest that FjaloriShqip endorses you or your use.

Keep the credits of the sources above as well. Reuse that does not follow these terms ends the licence for that user
(section 6 of CC BY-SA 4.0), and the rights holder may ask hosts and search engines to remove the copy.

Words sent by speakers through fjalorishqip.org/arberesh/ and fjalorishqip.org/sugjero/ are published under CC BY-SA 4.0,
as the senders agree on the form.
