import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { type Editions, CACHE, ROOT, cachePath, download, hiragana, isMain, readJson, readTable, table, zippedJson } from './sources.ts';
import { LATIN, LETTERS } from './language-letter-patterns.ts';
import { pageSection, readingsOnPage, wiktionaryPages } from './wiktionary-pages.ts';
import { type Find, HEADER, MEANINGS, entryFinder, readingFor, readingsOf } from './wiktionary-words.ts';

export type KaikkiRecord = {
  word: string;
  lang_code: string;
  pos?: string;
  translations?: { lang_code: string; word: string }[];
  senses?: { glosses?: string[] }[];
  forms?: { form?: string; ruby?: string[][] }[];
  sounds?: { alternative?: string }[];
};
type Load = (url: string, dump: string) => string;
type Pages = (edition: string, words: string[], dump: string) => Promise<Record<string, string>>;
type Meanings = Map<string, Set<string>>;

const REVIEWERS = ['enwiktionary', 'jmdict', 'AI'];
// Wiktionary editors leave these texts where a definition is still missing.
const MISSING_DEFINITION = /\{\{(defn|rfdef)\}\}|^Définition manquante|^\(Shinjitai\)$|^Leitura:?$/;

// Kaikki replaces files at the same address, so keep the downloads of each dump apart.
const dumpCache = (dump: string, cache = CACHE) => join(cache, 'kaikki', dump);

function cachedSource(url: string, dump: string) {
  const path = cachePath(url, dumpCache(dump));
  if (!existsSync(path)) throw new Error('Missing ' + path + '. Run npm run update:dictionaries.');
  return path;
}

export async function updateKaikki(directory: string, cache: string, request = fetch) {
  const manifest = join(directory, 'kaikki_sources.json');
  const sources = readJson<Editions>(manifest);
  for (const [edition, source] of Object.entries(sources)) {
    const base = 'https://kaikki.org/' + edition + 'wiktionary/';
    const response = await request(base + 'index.html', { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(base + ' returned ' + response.status);
    // Kaikki lists the extraction date first. Credit the original Wiktionary dump.
    const [entry, duplicate] = (await response.text()).matchAll(/\b([a-z]+)wiktionary dump dated (\d{4}-\d\d-\d\d)\b/g);
    const dump = entry?.[2];
    if (!dump || duplicate || entry[1] !== edition || dump < source.dump
        || !Number.isFinite(Date.parse(dump)) || !new Date(dump).toISOString().startsWith(dump))
      throw new Error('Review Kaikki dump date at ' + base);
    console.log('Downloading Kaikki', edition, dump);
    source.dump = dump;
    for (const url of source.files) {
      if (!url.startsWith(base)) throw new Error('Unexpected Kaikki URL for ' + edition + ': ' + url);
      await download(url, { cache: dumpCache(dump, cache), request, signal: AbortSignal.timeout(600000) });
    }
  }
  writeFileSync(manifest, JSON.stringify(sources, null, 2) + '\n');
}

async function* records({ files, dump }: Editions[string], load: Load): AsyncGenerator<KaikkiRecord> {
  for (const url of files) {
    const input = createReadStream(load(url, dump));
    const stream = url.endsWith('.gz') ? input.pipe(createGunzip()) : input;
    if (stream !== input) input.on('error', (error) => stream.destroy(error));
    const lines = createInterface({ input: stream, crlfDelay: Infinity });
    let japanese = false;
    for await (const line of lines) {
      const record: KaikkiRecord = JSON.parse(line);
      if (record.lang_code === 'ja' && record.word) japanese = true;
      yield record;
    }
    if (!japanese) throw new Error('No Japanese entries in ' + url);
  }
}

function givenReadings({ forms = [], sounds = [] }: Pick<KaikkiRecord, 'forms' | 'sounds'>) {
  const texts = forms.flatMap(({ form = '', ruby = [] }) =>
    hiragana(ruby.reduce((text, [kanji, kana]) => text.replace(kanji, kana), form)));
  texts.push(...sounds.map(({ alternative = '' }) => hiragana(alternative)));
  // JMdict lists 勉強, but Wiktionary can give the reading of the verb 勉強する.
  return new Set(texts.flatMap((text) => [text, text.replace(/する$/, '')]).filter((text) => /^[ぁ-ゖー]+$/.test(text)));
}

export async function selectEntries(
  records: Iterable<KaikkiRecord> | AsyncIterable<KaikkiRecord>, edition: string, languages: Set<string>, find: Find
) {
  const entries = new Map<string, Map<string, { fitting: Meanings; other: Meanings }>>();
  for await (const { word, lang_code, pos, translations = [], senses = [], forms, sounds } of records) {
    const main = find(word);
    if (lang_code !== 'ja' || !main) continue;
    const given = givenReadings({ forms, sounds });
    const fits = (reading: string) => given.has(hiragana(reading));
    const entry = given.size ? find(word, fits) : undefined;
    const unknown = given.size > 0 && !entry;
    // A name with a reading that JMdict lacks is another word, such as the surname 三輪 みわ.
    if (unknown && pos === 'name') continue;
    // Kaikki can attach the translations of a Japanese page to the section of another reading.
    const reading = entry && (edition !== 'ja' || entry === main) ? readingsOf(entry, word).find(fits)! : '';
    const candidates = edition === 'ja'
      ? translations.map((t) => [t.lang_code, t.word])
      : senses.flatMap((s) => (s.glosses ?? []).map((g) => [edition, g]));
    for (const [lang, value] of candidates) {
      if (!languages.has(lang) || typeof value !== 'string') continue;
      // Some editions put the date of the first use before the meaning, such as “[from 734]”.
      const gloss = value.trim().replace(/\s+/g, ' ').replace(/^\[[^\]]*\d[^\]]*\] ?/, '');
      // French pages about a character can list its codes in place of a meaning: “* Grade : Niveau 9 * Code JIS X 0208 : 367A”.
      if (!(LETTERS[lang] ?? LATIN).test(gloss) || /[ぁ-ヿ一-鿿]|\bGrade ?:/.test(gloss)) continue;
      if (MISSING_DEFINITION.test(gloss)) continue;
      if (!entries.has(word)) entries.set(word, new Map());
      const found = entries.get(word)!;
      if (!found.has(lang)) found.set(lang, { fitting: new Map(), other: new Map() });
      const meanings = found.get(lang)![unknown ? 'other' : 'fitting'];
      meanings.set(reading, (meanings.get(reading) ?? new Set()).add(gloss));
    }
  }
  // A reading that JMdict lacks can belong to another word. Use it only if nothing else remains.
  return new Map([...entries].map(([word, found]) => [word, new Map([...found].map(
    ([lang, { fitting, other }]) => [lang, fitting.size ? fitting : other]
  ))]));
}

function move(meanings: Meanings, gloss: string, from: string, to: string[]) {
  const left = meanings.get(from)!;
  left.delete(gloss);
  if (!left.size) meanings.delete(from);
  for (const reading of to) meanings.set(reading, (meanings.get(reading) ?? new Set()).add(gloss));
}

const ambiguous = (word: string, find: Find) => {
  const main = readingsOf(find(word)!, word);
  return !!find(word, (reading) => !main.includes(reading));
};

const cachedPages: Pages = (edition, words, dump) =>
  wiktionaryPages(edition, words, join(CACHE, 'wiktionary', dump, edition + '.json'));

export function reviewedReadings([header, ...rows]: string[][], find: Find) {
  assert.deepEqual(header, ['wiktionary', 'word', 'meaning', 'reading', 'source']);
  const reviewed = new Map<string, string[]>();
  for (const [edition, word, meaning, reading, source] of rows) {
    const key = [edition, word, meaning].join('\t');
    if (!find(word, (r) => r === reading) || !REVIEWERS.includes(source) || reviewed.get(key)?.includes(reading))
      throw new Error('Review reading ' + reading + ' for ' + key);
    reviewed.set(key, [...reviewed.get(key) ?? [], reading]);
  }
  return reviewed;
}

export async function refresh(
  directory: string, languages: Set<string>, find: Find,
  { reviewed = new Map<string, string[]>(), load = cachedSource as Load, pages = cachedPages } = {}
) {
  const sources = readJson<Editions>(join(directory, 'kaikki_sources.json'));
  const tables = new Map([...languages].map((lang) => [lang, [HEADER]]));
  const unused = new Set(reviewed.keys());
  let open = 0;
  for (const edition of Object.keys(sources).sort()) {
    console.log('Extracting', edition);
    const entries = await selectEntries(records(sources[edition], load), edition, languages, find);
    const unclear = [...entries.keys()].filter((word) => entries.get(word)!.get(edition)?.has('') && ambiguous(word, find));
    const texts = unclear.length ? await pages(edition, unclear, sources[edition].dump) : {};
    for (const word of [...entries.keys()].sort()) {
      const values = entries.get(word)!;
      const section = pageSection(texts[word] ?? '', word, (kana) => {
        const entry = find(word, (reading) => hiragana(reading) === kana);
        return entry ? readingFor(entry, word, find) : '';
      });
      for (const meanings of values.values()) {
        for (const gloss of [...meanings.get('') ?? []]) {
          const found = readingsOnPage(section, gloss);
          if (found.length) move(meanings, gloss, '', found);
        }
        for (const [reading, glosses] of [...meanings]) {
          for (const gloss of [...glosses]) {
            const key = [edition, word, gloss].join('\t');
            const found = reviewed.get(key);
            // The review replaces a reading only for translations, which Kaikki can attach to the wrong section.
            if (found && (!reading || edition === 'ja')) {
              move(meanings, gloss, reading, found);
              unused.delete(key);
            } else if (!reading && ambiguous(word, find)) open++;
          }
        }
      }
      for (const lang of [...values.keys()].sort())
        for (const [reading, glosses] of values.get(lang)!)
          for (const gloss of glosses) tables.get(lang)!.push([edition, word, reading, gloss]);
    }
  }

  console.log(open + ' meanings have no reading and go to the main entry.');
  if (unused.size) console.log('Review stale readings:\n' + [...unused].join('\n'));

  // Replace the reviewed tables only after every edition has succeeded.
  const target = join(directory, MEANINGS);
  const temporary = join(directory, randomUUID());
  mkdirSync(temporary);
  try {
    for (const [lang, rows] of tables) writeFileSync(join(temporary, lang + '.tsv'), table(rows));
    rmSync(target, { recursive: true, force: true });
    renameSync(temporary, target);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

if (isMain(import.meta.url)) {
  const [header] = readTable(join(ROOT, 'content/wikipedia/kanji_meanings.tsv'));
  const languages = new Set(header.slice(1).filter((l) => l !== 'en'));
  const { words } = await zippedJson('jmdict');
  const directory = join(ROOT, 'content/wiktionary');
  const find = entryFinder(words, readTable(join(directory, 'main_readings.tsv')));
  await refresh(directory, languages, find, {
    reviewed: reviewedReadings(readTable(join(directory, 'reviewed_readings.tsv')), find),
  });
}
