import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';

type Terms = Map<string, string[]>;
type Entry = { id: string; kanji: { text: string }[]; sense: { gloss: { text: string }[] }[] };
export type Correction = {
  spelling: string; jmdict_id: string; replacement: string[]; original: string[] | null;
  reason: string; upstream: string;
};

export const HEADER = ['edition', 'word', 'language', 'meaning'];

export function dictionaries([header, ...rows]: string[][], editions: object, languages: string[]) {
  assert.deepEqual(header, HEADER, 'Expected the Kaikki extract header');
  const byLanguage = (): Record<string, Terms> => Object.fromEntries(languages.map((lang) => [lang, new Map<string, string[]>()]));
  const defined = byLanguage(), translated = byLanguage();
  for (const row of rows) {
    const [edition, word, lang, meaning] = row;
    if (!Object.hasOwn(editions, edition) || !Object.hasOwn(defined, lang) || ![lang, 'ja'].includes(edition))
      throw new Error('Unexpected Kaikki source ' + edition + ' for ' + lang);
    const terms = edition === 'ja' ? translated[lang] : defined[lang];
    const values = terms.get(word) ?? [];
    if (row.length !== 4 || !word || !meaning || values.includes(meaning))
      throw new Error('Invalid Kaikki row for ' + row);
    values.push(meaning);
    terms.set(word, values);
  }
  return { defined, translated };
}

// Match by spelling only when it identifies one dictionary entry.
export function uniqueEntries(words: Entry[]) {
  const entries = new Map<string, Entry | null>();
  for (const entry of words) {
    for (const { text } of entry.kanji) {
      const ambiguous = entries.has(text) && entries.get(text)?.id !== entry.id;
      entries.set(text, ambiguous ? null : entry);
    }
  }
  return entries;
}

export function matchWords(
  definitions: Terms, language: string, entries: Map<string, Entry | null>, corrections: Correction[] = []
) {
  const result = new Map<string, string[]>();
  for (const [text, values] of definitions) {
    const entry = entries.get(text);
    if (!entry) continue;
    // Capitalized Russian transliterations can be names unrelated to the JMdict sense.
    const filterNames = language === 'ru' &&
      !entry.sense.some((s) => s.gloss.some((g) => /^\p{Uppercase}/u.test(g.text)));
    const glosses = filterNames ? values.filter((g) => !/^[А-ЯЁ][а-яё-]+$/.test(g)) : values;
    if (glosses.length) result.set(text, glosses.slice(0, 3));
  }
  const patched = new Set();
  for (const patch of corrections) {
    const { spelling, jmdict_id, replacement, original } = patch;
    const key = language + ' correction for ' + spelling;
    if (patched.has(spelling) || entries.get(spelling)?.id !== jmdict_id)
      throw new Error('Ambiguous or unknown ' + key);
    patched.add(spelling);
    if (!patch.reason || !patch.upstream || !Array.isArray(replacement) || !replacement.length ||
        !replacement.every((g) => typeof g === 'string' && g.trim()))
      throw new Error('Incomplete ' + key);
    if (!isDeepStrictEqual(result.get(spelling) ?? null, original) || (original === null && definitions.has(spelling)))
      throw new Error('Review stale ' + key);
    result.set(spelling, replacement);
  }
  return result;
}
