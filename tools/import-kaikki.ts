import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { pipeline } from 'node:stream/promises';
import { isDeepStrictEqual } from 'node:util';
import { createGunzip } from 'node:zlib';
import { type Pin, type Editions, CACHE, ROOT, isMain, readJson, readTable, table, zippedJson } from './sources.ts';
import { LATIN, LETTERS } from './language-letter-patterns.ts';
import { HEADER } from './wiktionary-words.ts';

export type KaikkiRecord = {
  word: string;
  lang_code: string;
  translations?: { lang_code: string; word: string }[];
  senses?: { glosses?: string[] }[];
};
type Load = (file: Pin) => string | Promise<string>;

async function checksum(path: string) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

async function download(url: string, directory: string, request: typeof fetch, expected?: string) {
  mkdirSync(directory, { recursive: true });
  const temporary = join(directory, randomUUID());
  try {
    const response = await request(url, { signal: AbortSignal.timeout(120000) });
    if (response.status !== 200 || !response.body) throw new Error(url + ' returned ' + response.status);
    await pipeline(response.body, createWriteStream(temporary));
    const digest = await checksum(temporary);
    if (expected !== undefined && digest !== expected) throw new Error('Review updated Kaikki snapshot: ' + url);
    renameSync(temporary, join(directory, digest));
    return digest;
  } finally {
    rmSync(temporary, { force: true });
  }
}

async function cachedSource({ url, sha256 }: Pin) {
  const directory = join(CACHE, 'kaikki');
  const target = join(directory, sha256);
  if (!existsSync(target) || await checksum(target) !== sha256) await download(url, directory, fetch, sha256);
  return target;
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
    for (const file of source.files) {
      if (!file.url.startsWith(base)) throw new Error('Unexpected Kaikki URL for ' + edition + ': ' + file.url);
      file.sha256 = await download(file.url, join(cache, 'kaikki'), request);
    }
  }
  writeFileSync(manifest, JSON.stringify(sources, null, 2) + '\n');
}

async function* records(files: Pin[], load: Load): AsyncGenerator<KaikkiRecord> {
  for (const file of files) {
    const input = createReadStream(await load(file));
    const stream = file.url.endsWith('.gz') ? input.pipe(createGunzip()) : input;
    if (stream !== input) input.on('error', (error) => stream.destroy(error));
    const lines = createInterface({ input: stream, crlfDelay: Infinity });
    let japanese = false;
    for await (const line of lines) {
      const record: KaikkiRecord = JSON.parse(line);
      if (record.lang_code === 'ja' && record.word) japanese = true;
      yield record;
    }
    if (!japanese) throw new Error('No Japanese entries in ' + file.url);
  }
}

export async function selectEntries(
  records: Iterable<KaikkiRecord> | AsyncIterable<KaikkiRecord>, edition: string,
  languages: Set<string>, spellings: Set<string>
) {
  const entries = new Map<string, Map<string, string[] | null>>();
  for await (const { word, lang_code, translations = [], senses = [] } of records) {
    if (lang_code !== 'ja' || !spellings.has(word)) continue;
    const values = new Map<string, Set<string>>();
    const candidates = edition === 'ja'
      ? translations.map((t) => [t.lang_code, t.word])
      : senses.flatMap((s) => (s.glosses ?? []).map((g) => [edition, g]));
    for (const [lang, value] of candidates) {
      if (!languages.has(lang) || typeof value !== 'string') continue;
      const gloss = value.trim().replace(/\s+/g, ' ');
      if ([...gloss].length > 120 || !(LETTERS[lang] ?? LATIN).test(gloss) || /[ぁ-ヿ一-鿿]/.test(gloss)) continue;
      if (!values.has(lang)) values.set(lang, new Set());
      values.get(lang)!.add(gloss);
    }
    // Multiple records may contribute different languages, but conflicting senses need review.
    for (const [lang, glosses] of values) {
      if (!entries.has(word)) entries.set(word, new Map());
      const found = entries.get(word)!;
      const list = [...glosses];
      found.set(lang, found.has(lang) && !isDeepStrictEqual(found.get(lang), list) ? null : list);
    }
  }
  return entries;
}

export async function refresh(
  directory: string, languages: Set<string>, spellings: Set<string>, load: Load = cachedSource
) {
  const sources = readJson<Editions>(join(directory, 'kaikki_sources.json'));
  const rows = [HEADER];
  for (const edition of Object.keys(sources).sort()) {
    console.log('Extracting', edition);
    const entries = await selectEntries(records(sources[edition].files, load), edition, languages, spellings);
    for (const word of [...entries.keys()].sort()) {
      const values = entries.get(word)!;
      for (const lang of [...values.keys()].sort())
        for (const gloss of values.get(lang) ?? []) rows.push([edition, word, lang, gloss]);
    }
  }

  // Replace the reviewed table only after every edition has succeeded.
  const target = join(directory, 'kaikki_word_meanings.tsv');
  const content = table(rows);
  if (existsSync(target) && readFileSync(target, 'utf8') === content) return;
  const temporary = join(directory, randomUUID());
  try {
    writeFileSync(temporary, content);
    renameSync(temporary, target);
  } finally {
    rmSync(temporary, { force: true });
  }
}

if (isMain(import.meta.url)) {
  const [header] = readTable(join(ROOT, 'content/wikipedia/kanji_meanings.tsv'));
  const languages = new Set(header.slice(1).filter((l) => l !== 'en'));
  const { words } = await zippedJson('jmdict');
  const spellings = new Set(words.flatMap((w) => w.kanji.map((form) => form.text)));
  await refresh(join(ROOT, 'content/wiktionary'), languages, spellings);
}
