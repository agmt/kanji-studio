import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import type { DictionaryWord as Entry } from './sources.ts';

type Terms = Map<string, Map<string, string[]>>;
export type Find = (text: string, fits?: (reading: string) => boolean) => Entry | undefined;
export type Correction = {
  spelling: string; jmdict_id: string; replacement: string[]; original: string[] | null;
  reason: string; upstream: string;
};

export const HEADER = ['wiktionary', 'word', 'reading', 'meaning'];
export const MEANINGS = 'kaikki_word_meanings';

export function dictionaries([header, ...rows]: string[][], editions: object, language: string) {
  assert.deepEqual(header, HEADER, 'Expected the Kaikki extract header');
  const defined: Terms = new Map(), translated: Terms = new Map();
  for (const row of rows) {
    const [edition, word, reading, meaning] = row;
    if (!Object.hasOwn(editions, edition) || ![language, 'ja'].includes(edition))
      throw new Error('Unexpected Kaikki source ' + edition + ' for ' + language);
    const terms = edition === 'ja' ? translated : defined;
    if (!terms.has(word)) terms.set(word, new Map());
    const values = terms.get(word)!.get(reading) ?? [];
    if (row.length !== 4 || !word || !meaning || values.includes(meaning))
      throw new Error('Invalid Kaikki row for ' + language + ': ' + row);
    terms.get(word)!.set(reading, [...values, meaning]);
  }
  return { defined, translated };
}

export const applies = (forms: string[], value: string) => forms.includes('*') || forms.includes(value);
export const inUse = ({ misc }: Pick<Entry['sense'][number], 'misc'>) => !misc.some((m) => ['arch', 'obs', 'rare'].includes(m));
export const readingsOf = ({ kana }: Entry, text: string) => kana.filter((k) => applies(k.appliesToKanji, text)).map((k) => k.text);

// Another entry can share a reading, so take one that leads back to this entry.
export const readingFor = (entry: Entry, text: string, find: Find) =>
  readingsOf(entry, text).find((reading) => find(text, (r) => r === reading) === entry) ?? '';

const AFFIXES = ['aux', 'aux-v', 'ctr', 'n-pref', 'n-suf', 'pref', 'prt', 'suf'];

function rank(entry: Entry, text: string) {
  const sense = entry.sense.find(inUse);
  return [
    !!sense, entry.kanji.some((k) => k.text === text && k.common),
    !!sense?.partOfSpeech.some((p) => !AFFIXES.includes(p)), entry.sense.length,
  ].map(Number);
}

const best = (entries: Entry[], text: string) => entries.reduce((first, entry) => {
  const [a, b] = [rank(first, text), rank(entry, text)];
  const i = a.findIndex((value, i) => value !== b[i]);
  return i >= 0 && b[i] > a[i] ? entry : first;
});

// Several JMdict entries can share a spelling. Prefer the main entry among those with a fitting reading.
export function entryFinder(words: Entry[], [, ...reviewed]: string[][]): Find {
  const shared = new Map<string, Set<Entry>>();
  for (const entry of words)
    for (const { text } of entry.kanji) shared.set(text, (shared.get(text) ?? new Set()).add(entry));
  const main = new Map([...shared].map(([text, entries]) => [text, best([...entries], text)]));
  for (const [text, reading] of reviewed) {
    const [entry, duplicate] = [...shared.get(text) ?? []].filter((e) => readingsOf(e, text)[0] === reading);
    if (!entry || duplicate) throw new Error('Review main reading ' + reading + ' for ' + text);
    main.set(text, entry);
  }
  return (text, fits) => {
    const first = main.get(text);
    if (!first || !fits || readingsOf(first, text).some(fits)) return first;
    const others = [...shared.get(text)!].filter((e) => readingsOf(e, text).some(fits));
    return others.length ? best(others, text) : undefined;
  };
}

export function matchWords(definitions: Terms, language: string, find: Find, corrections: Correction[] = []) {
  const result: Terms = new Map();
  for (const [text, readings] of definitions) {
    const found = new Map<string, string[]>();
    // Meanings without a reading follow those that name the reading of the entry.
    for (const [reading, values] of [...readings].sort(([a], [b]) => Number(!a) - Number(!b))) {
      const entry = find(text, reading ? (r) => r === reading : undefined);
      if (!entry) continue;
      // Capitalized Russian transliterations can be names unrelated to the JMdict sense.
      const filterNames = language === 'ru' &&
        !entry.sense.some((s) => s.gloss.some((g) => /^\p{Uppercase}/u.test(g.text)));
      const glosses = filterNames ? values.filter((g) => !/^[А-ЯЁ][а-яё-]+$/.test(g)) : values;
      const merged = [...new Set([...found.get(entry.id) ?? [], ...glosses])].slice(0, 3);
      if (merged.length) found.set(entry.id, merged);
    }
    if (found.size) result.set(text, found);
  }
  const patched = new Set();
  for (const patch of corrections) {
    const { spelling, jmdict_id, replacement, original } = patch;
    const key = language + ' correction for ' + spelling;
    if (patched.has(spelling) || find(spelling)?.id !== jmdict_id)
      throw new Error('Ambiguous or unknown ' + key);
    patched.add(spelling);
    if (!patch.reason || !patch.upstream || !Array.isArray(replacement) || !replacement.length ||
        !replacement.every((g) => typeof g === 'string' && g.trim()))
      throw new Error('Incomplete ' + key);
    if (!isDeepStrictEqual(result.get(spelling)?.get(jmdict_id) ?? null, original) || (original === null && definitions.has(spelling)))
      throw new Error('Review stale ' + key);
    result.set(spelling, new Map([...result.get(spelling) ?? [], [jmdict_id, replacement]]));
  }
  return result;
}
