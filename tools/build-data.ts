import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Kanji, Part, Word, Detail, Language, Meanings } from '../web/src/model.ts';
import type { DictionaryWord, Editions, Group, Instructions } from './sources.ts';
import { ROOT, JOYO_GRADES, glyphs, readJson, readSource, readTable, table, zippedJson } from './sources.ts';
import { type Correction, MEANINGS, applies, dictionaries, entryFinder, inUse, matchWords, readingsOf } from './wiktionary-words.ts';

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');

type Candidate = { word: Word; common: boolean; length: number; glossLength: number };
type Pool = { itself: Set<Candidate>; base: Candidate[]; own: Record<string, Candidate[]>; glossary: Record<string, Candidate[]> };
type Entry = Pick<Kanji, 'meanings' | 'on' | 'kun'>;

const OUT = join(ROOT, 'build/data');
const WIKIPEDIA = join(ROOT, 'content/wikipedia');
const WIKTIONARY = join(ROOT, 'content/wiktionary');
const CORRECTIONS = 'word_meaning_corrections.json';
const correctionFile = join(WIKTIONARY, CORRECTIONS);
const corrections = existsSync(correctionFile)
  ? readJson<Partial<Record<Language, Correction[]>>>(correctionFile)
  : {};
const hasCorrections = Object.values(corrections).some((rows) => rows.length > 0);
const DETAILS_PER_BATCH = 5;
const write = (file: string, value: unknown) => writeFileSync(join(OUT, file), JSON.stringify(value));
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

function glosses(entry: DictionaryWord, form: string, kana: string) {
  const sense = entry.sense.find((s) => applies(s.appliesToKanji, form) && applies(s.appliesToKana, kana) && inUse(s));
  return sense?.gloss.slice(0, 3).map((g) => g.text) ?? [];
}

function byRank(a: Candidate, b: Candidate) {
  return Number(b.common) - Number(a.common) || Number(a.length === 1) - Number(b.length === 1)
    || a.length - b.length || a.glossLength - b.glossLength || compare(a.word.id, b.word.id);
}

function keep(options: Candidate[], candidate: Candidate) {
  if (options.some(({ word }) => word.text === candidate.word.text)) return;
  options.push(candidate);
  options.sort(byRank);
  if (options.length > 4) options.pop();
}

async function wordsFor(kanji: Map<string, Kanji>, exampleChars: Set<string>, languages: Language[], editions: Editions) {
  const { words: jmdict } = await zippedJson('jmdict');
  const find = entryFinder(jmdict, readTable(join(WIKTIONARY, 'main_readings.tsv')));
  for (const lang of Object.keys(corrections))
    assert(lang !== 'ja' && Object.hasOwn(editions, lang), 'Missing Wiktionary edition for ' + lang);
  const defined: Record<string, ReturnType<typeof matchWords>> = {}, translated: typeof defined = {};
  for (const lang of languages) {
    const terms = dictionaries(readTable(join(WIKTIONARY, MEANINGS, lang + '.tsv')), editions, lang);
    defined[lang] = matchWords(terms.defined, lang, find, corrections[lang]);
    translated[lang] = matchWords(terms.translated, lang, find);
  }

  const pools = new Map<string, Pool>();
  for (const char of exampleChars) pools.set(char, { itself: new Set(), base: [], own: {}, glossary: {} });
  const words = new Map<string, Word>();
  for (const entry of jmdict) {
    for (const { text, common } of entry.kanji) {
      const chars = [...text];
      const letters = [...new Set(chars)].filter((c) => pools.has(c));
      if (!letters.length || chars.length > 10) continue;
      const [kana] = readingsOf(entry, text);
      if (!kana) continue;
      const en = glosses(entry, text, kana);
      if (!en.length) continue;
      const word: Word = { id: entry.id, text, kana, meanings: { en } };
      if (common && chars.length === 2 && chars.every((c) => kanji.has(c)) && !words.has(entry.id))
        words.set(entry.id, word);
      const main = find(text)!;
      const candidate = { common, length: chars.length, glossLength: [...en[0]].length, word };
      const itself = pools.get(text)?.itself;
      if (main === entry) {
        itself?.add(candidate);
        for (const c of letters) keep(pools.get(c)!.base, candidate);
      }
      for (const lang of languages) {
        const [own, other] = [defined[lang].get(text), translated[lang].get(text)];
        const values = own?.get(entry.id) ?? other?.get(entry.id);
        if (!values) continue;
        word.meanings[lang] = values;
        const glossary = !own?.has(entry.id) && Object.hasOwn(editions, lang);
        if (glossary) (word.glossary ??= []).push(lang);
        // Another entry supplies the example only if this Wiktionary has no meaning for the main entry.
        if (main !== entry && (glossary ? other : own ?? other)?.has(main.id)) continue;
        itself?.add(candidate);
        for (const c of letters) {
          const pool = pools.get(c)!;
          const choices = glossary ? pool.glossary : pool.own;
          keep(choices[lang] ??= [], candidate);
        }
      }
    }
  }
  // Keep the base four first, then fill each language's selection with definitions before translations.
  // The page moves the kanji itself to the top only in languages that have a meaning for it.
  const examples = new Map<string, Word[]>();
  for (const [char, { itself, base, own, glossary }] of pools) {
    const seen = new Set(base.map(({ word }) => word.id + word.text));
    const extra = [];
    for (const lang of languages) {
      const choices = [...own[lang] ?? [], ...glossary[lang] ?? []];
      for (const candidate of choices.slice(0, 4)) {
        const key = candidate.word.id + candidate.word.text;
        if (!seen.has(key)) extra.push(candidate);
        seen.add(key);
      }
    }
    const chosen = new Set([...base, ...extra.sort(byRank), ...itself]);
    examples.set(char, [...chosen].map(({ word }) => word));
  }
  return { words: [...words.values()], examples };
}

function parts(node: Group, dictionary: Map<string, Entry>): Part[] {
  const result: Part[] = [];
  for (const child of node.children) {
    if ('stroke' in child) continue;
    const name = child.element || child.phon;
    if (name) {
      const part: Part = { name, first: child.first, last: child.last, position: child.position ?? null, radical: !!child.radical };
      let lookup = dictionary.has(name) ? name : child.original;
      if (!lookup && !child.element) lookup = name.match(/^(.)V[0-9]*$/u)?.[1];
      if (lookup && dictionary.has(lookup)) part.entry = lookup;
      result.push(part);
    }
    result.push(...parts(child, dictionary));
  }
  return result;
}

function writeBatches(ordered: Kanji[], details: Map<string, Detail>) {
  const dir = join(OUT, 'batches');
  mkdirSync(dir, { recursive: true });
  const names = new Set<string>();
  for (const grade of Map.groupBy(ordered, (k) => k.grade).values()) {
    for (let start = 0; start < grade.length; start += DETAILS_PER_BATCH) {
      const members = grade.slice(start, start + DETAILS_PER_BATCH);
      const data = JSON.stringify(Object.fromEntries(members.map(({ char }) => [char, details.get(char)])));
      const name = sha256(data).slice(0, 16);
      writeFileSync(join(dir, name + '.json'), data);
      names.add(name);
      for (const k of members) k.batch = name;
    }
  }
  for (const old of readdirSync(dir))
    if (old.endsWith('.json') && !names.has(old.slice(0, -5))) unlinkSync(join(dir, old));
  return [...names].sort();
}

async function characters(sources: Instructions) {
  const chars = new Map<string, Kanji>();
  const dictionary = new Map<string, Entry>();
  const counts = new Map<string, number[]>();
  const levels: Record<string, { jlpt_new?: number }> = JSON.parse((await readSource('jlpt')).toString());
  for (const { misc, literal: char, readingMeaning } of (await zippedJson('kanjidic2')).characters) {
    const meanings: Meanings = {}, on: string[] = [], kun: string[] = [];
    for (const group of readingMeaning?.groups ?? []) {
      for (const { type, value } of group.readings) {
        if (type === 'ja_on') on.push(value);
        if (type === 'ja_kun') kun.push(value);
      }
      for (const { lang, value } of group.meanings)
        if (lang === 'en' || lang === 'fr' || lang === 'es' || lang === 'pt') (meanings[lang] ??= []).push(value);
    }
    const entry = { meanings, on, kun };
    if (Object.keys(meanings).length || on.length || kun.length) dictionary.set(char, entry);
    if (!misc.grade || !JOYO_GRADES.has(misc.grade)) continue;
    assert(meanings.en?.length && (on.length || kun.length), char);
    chars.set(char, {
      char, grade: misc.grade, ...entry,
      jlpt: levels[char]?.jlpt_new || undefined,
      frequency: misc.frequency || undefined,
      strokes: 0,
    });
    counts.set(char, misc.strokeCounts);
  }
  assert.equal(chars.size, 2136);
  const [header, ...rows] = readTable(join(WIKIPEDIA, 'kanji_meanings.tsv'));
  assert.deepEqual(header, ['kanji', ...Object.keys(sources)], 'Unexpected Wikipedia language columns');
  const seen = new Set();
  for (const [char, ...values] of rows) {
    assert(chars.has(char) && !seen.has(char), 'Invalid Wikipedia row for ' + char);
    seen.add(char);
    const { meanings } = chars.get(char)!;
    values.forEach((gloss, i) => {
      if (!gloss) return;
      const lang = header[i + 1] as Language;
      const others = (meanings[lang] ?? []).filter((m) => m.toLowerCase() !== gloss.toLowerCase());
      meanings[lang] = [gloss, ...others];
    });
  }
  assert.equal(seen.size, chars.size, 'Wikipedia extract must cover all study kanji');
  const drawings = await glyphs(chars);
  const details = new Map<string, Detail>(), exampleChars = new Set(chars.keys());
  for (const [char, k] of chars) {
    const { strokes, tree } = drawings.get(char)!;
    assert(counts.get(char)!.includes(strokes.length), 'Stroke count mismatch for ' + char);
    k.strokes = strokes.length;
    const groups = parts(tree, dictionary);
    details.set(char, { paths: strokes, parts: groups, examples: [], entries: {} });
    for (const part of groups) if (part.entry) exampleChars.add(part.entry);
  }
  return { chars, dictionary, details, exampleChars };
}

function credits(sources: Instructions, editions: Editions, words: Word[], examples: Map<string, Word[]>) {
  const lines = [readFileSync(join(ROOT, 'docs/attribution.md'), 'utf8')
    .replaceAll('../content/wikipedia/kanji_meanings.tsv', 'wikipedia-kanji.tsv')
    .replaceAll('../content/wikipedia/kanji_list_instructions.json', '#wikipedia-contributors-and-source-revisions')
    .replaceAll('../content/wiktionary/kaikki_sources.json', '#wiktionary-dictionaries'),
    '## Wikipedia contributors and source revisions', ''];
  for (const [lang, pages] of Object.entries(sources))
    for (const page of pages)
      lines.push(`- [${lang} · ${page.title}](https://${lang}.wikipedia.org/w/index.php?oldid=${page.revision})`);
  lines.push('', '## Wiktionary dictionaries', '');
  for (const [edition, source] of Object.entries(editions)) {
    lines.push(`- [${edition} Wiktionary contributors](https://${edition}.wiktionary.org/), dump ${source.dump}`);
    for (const url of source.files) lines.push(`  - [Kaikki extract](${url})`);
  }
  const headwords = new Set<string>();
  for (const group of [words, ...examples.values()]) {
    for (const word of group) {
      for (const lang of Object.keys(word.meanings) as Language[]) {
        if (lang === 'en') continue;
        const edition = editions[lang] && !word.glossary?.includes(lang) ? lang : 'ja';
        headwords.add(edition + '\t' + word.text);
      }
    }
  }
  const rows = [['edition', 'word', 'source']];
  for (const key of [...headwords].sort()) {
    const [edition, word] = key.split('\t');
    rows.push([edition, word, `https://${edition}.wiktionary.org/wiki/${encodeURIComponent(word)}`]);
  }
  writeFileSync(join(OUT, 'wiktionary-headwords.tsv'), table(rows));
  lines.push('', '[Contributors for each reused headword](wiktionary-headwords.tsv)', '');
  if (hasCorrections) lines.push('[Local word corrections](' + CORRECTIONS + ')', '');
  writeFileSync(join(OUT, 'ATTRIBUTION.md'), lines.join('\n'));
}

async function main() {
  const inputs = ['tools/build-data.ts', 'tools/sources.ts', 'tools/wiktionary-words.ts',
    'package-lock.json', 'docs/attribution.md', 'content/wikipedia/kanji_meanings.tsv',
    'content/wikipedia/kanji_list_instructions.json',
    'content/wiktionary/kaikki_sources.json', 'content/wiktionary/main_readings.tsv'].map((file) => join(ROOT, file));
  inputs.push(...readdirSync(join(WIKTIONARY, MEANINGS)).sort().map((file) => join(WIKTIONARY, MEANINGS, file)));
  const required = ['index.json', 'words.json', 'ATTRIBUTION.md', 'wikipedia-kanji.tsv', 'wiktionary-headwords.tsv'];
  if (existsSync(correctionFile)) inputs.push(correctionFile);
  if (hasCorrections) required.push(CORRECTIONS);
  else rmSync(join(OUT, CORRECTIONS), { force: true });
  const signature = sha256(Buffer.concat(inputs.map((file) => readFileSync(file))));
  // Keep cache metadata outside the directory Vite publishes.
  const stamp = join(ROOT, '.cache/study-data.stamp');
  const [previous, ...saved] = existsSync(stamp) ? readFileSync(stamp, 'utf8').split('\n') : [];
  const dir = join(OUT, 'kanji');
  mkdirSync(dir, { recursive: true });
  if (signature === previous && saved.length && saved.every((name) => existsSync(join(OUT, 'batches', name + '.json')))
      && required.every((file) => existsSync(join(OUT, file))) && readdirSync(dir).filter((f) => f.endsWith('.json')).length === 2136) return;

  const sources = readJson<Instructions>(join(WIKIPEDIA, 'kanji_list_instructions.json'));
  const editions = readJson<Editions>(join(WIKTIONARY, 'kaikki_sources.json'));
  const { chars, dictionary, details, exampleChars } = await characters(sources);
  const languages = Object.keys(sources).filter((lang) => lang !== 'en') as Language[];
  const { words, examples } = await wordsFor(chars, exampleChars, languages, editions);
  for (const [char, detail] of details) {
    assert(examples.get(char)?.length, 'Missing examples for ' + char);
    detail.examples = examples.get(char)!;
    for (const { entry } of detail.parts)
      if (entry) detail.entries[entry] = { ...dictionary.get(entry)!, examples: examples.get(entry)! };
    write('kanji/' + char.codePointAt(0)!.toString(16) + '.json', detail);
  }
  const first = [...'山川日月木林森火水人大小本上下中田口石空'];
  const intro = new Map(first.map((char, i) => [char, i]));
  const ordered = [...chars.values()].sort((a, b) => a.grade - b.grade
    || (intro.get(a.char) ?? first.length) - (intro.get(b.char) ?? first.length) || compare(a.char, b.char));
  const batches = writeBatches(ordered, details);
  write('index.json', ordered);
  const lines = (await readSource('word-frequency')).toString().split(/\r?\n/);
  const ranks = new Map(lines.map((line, i) => [line.slice(0, line.lastIndexOf(' ')), i + 1]));
  for (const word of words) if (ranks.has(word.text)) word.frequency = ranks.get(word.text);
  write('words.json', words);
  copyFileSync(join(WIKIPEDIA, 'kanji_meanings.tsv'), join(OUT, 'wikipedia-kanji.tsv'));
  if (hasCorrections) copyFileSync(correctionFile, join(OUT, CORRECTIONS));
  credits(sources, editions, words, examples);
  writeFileSync(stamp, [signature, ...batches].join('\n'));
  console.log(`Built ${chars.size} kanji and ${words.length} compound word entries.`);
}

await main();
