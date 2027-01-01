import { isTag, type Element } from 'domhandler';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { parseDocument, DomUtils } from 'htmlparser2';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';

export type Editions = Record<string, { files: string[]; dump: string }>;
export type Page = { title: string; revision: number } &
  ({ kanji: string } | { character: string; meaning: string });
export type Instructions = Record<string, Page[]>;

// Fields read from the pinned jmdict-simplified archives.
export type DictionaryWord = {
  id: string;
  kanji: { text: string; common: boolean }[];
  kana: { text: string; common: boolean; appliesToKanji: string[] }[];
  sense: { appliesToKanji: string[]; appliesToKana: string[]; misc: string[]; partOfSpeech: string[]; gloss: { text: string }[] }[];
};
type Character = {
  literal: string;
  misc: { grade: number | null; strokeCounts: number[]; frequency: number | null; jlptLevel: number | null };
  radicals: { value: number }[];
  readingMeaning?: { groups: {
    readings: { type: string; value: string }[];
    meanings: { lang: string; value: string }[];
  }[] };
};
type Archives = {
  kanjidic2: { characters: Character[] };
  jmdict: { words: DictionaryWord[] };
  kradfile: { kanji: Record<string, string[]> };
  radkfile: { radicals: Record<string, { kanji: string[] }> };
};
export type Group = {
  first: number;
  last: number;
  children: (Group | { stroke: number; type: string })[];
  element?: string;
  phon?: string;
  original?: string;
  position?: string;
  radical?: string;
  part?: string;
};

export const ROOT = resolve(import.meta.dirname, '..');
export const CACHE = join(ROOT, '.cache/sources');
export const JOYO_GRADES = new Set<number | null>([1, 2, 3, 4, 5, 6, 8]);
export const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8'));
export const readTable = (path: string): string[][] => parse(readFileSync(path), { delimiter: '\t' });
export const table = (rows: string[][]) => stringify(rows, { delimiter: '\t', record_delimiter: '\n' });
export const hiragana = (text: string) => text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const isMain = (url: string) => process.argv[1] && resolve(process.argv[1]) === fileURLToPath(url);

export const JMDICT_SIMPLIFIED = '3.6.2+20261228215504';
export const KANJIVG = '20260714';
export const KANJI_ALIVE = 'e1e24d39fc43e839948a8c7e99743b0994dedad5';
const jms = `https://github.com/scriptin/jmdict-simplified/releases/download/${JMDICT_SIMPLIFIED}`;
export const SOURCES = {
  'kanjidic2': `${jms}/kanjidic2-all-${JMDICT_SIMPLIFIED}.json.zip`,
  'kradfile': `${jms}/kradfile-${JMDICT_SIMPLIFIED}.json.zip`,
  'radkfile': `${jms}/radkfile-${JMDICT_SIMPLIFIED}.json.zip`,
  'jmdict': `${jms}/jmdict-eng-${JMDICT_SIMPLIFIED}.json.zip`,
  'kanjivg': `https://github.com/KanjiVG/kanjivg/releases/download/r${KANJIVG}/kanjivg-${KANJIVG}-main.zip`,
  'kanjialive': `https://raw.githubusercontent.com/kanjialive/kanji-data-media/${KANJI_ALIVE}/language-data/ka_data.csv`,
  'jlpt': `https://raw.githubusercontent.com/davidluzgouveia/kanji-data/00fd7079c3890f430759536f91aa5e854ec0ca4f/kanji-jouyou.json`,
  'word-frequency': `https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2016/ja/ja_50k.txt`,
};

type Download = { cache?: string; request?: typeof fetch; signal?: AbortSignal };

// The address contains the version, so a new version never reuses an old file.
export const cachePath = (url: string, cache = CACHE) => join(cache, url.replace('https://', ''));

export async function download(url: string, { cache = CACHE, request = fetch, signal }: Download = {}) {
  const path = cachePath(url, cache);
  const temporary = join(cache, randomUUID());
  mkdirSync(dirname(path), { recursive: true });
  try {
    const response = await request(url, { signal });
    if (response.status !== 200 || !response.body) throw new Error(url + ' returned ' + response.status);
    await writeFile(temporary, response.body);
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}

export async function readSource(name: keyof typeof SOURCES, { url = SOURCES[name], ...options }: Download & { url?: string } = {}) {
  const path = cachePath(url, options.cache);
  if (!existsSync(path)) await download(url, options);
  const data = readFileSync(path);
  console.log(name, url, data.length, 'bytes');
  return data;
}

export async function zippedJson<K extends keyof Archives>(name: K): Promise<Archives[K]> {
  const files = unzipSync(await readSource(name));
  return JSON.parse(Buffer.from(Object.values(files)[0]).toString());
}

function strokeGroup(group: Element, strokes: string[]): Group {
  // The KanjiVG namespace URI varies across files. Use local attribute names.
  const attrs = Object.fromEntries(Object.entries(group.attribs).map(([k, v]) => [k.split(':').at(-1)!, v]));
  const node: Group = { first: strokes.length + 1, children: [], ...attrs, last: 0 };
  for (const child of group.children) {
    if (!isTag(child)) continue;
    if (child.name === 'g') node.children.push(strokeGroup(child, strokes));
    if (child.name === 'path') {
      strokes.push(child.attribs.d);
      node.children.push({ stroke: strokes.length, type: child.attribs['kvg:type'] });
    }
  }
  node.last = strokes.length;
  return node;
}

export async function glyphs(wanted?: { has(char: string): boolean }) {
  const result = new Map<string, { strokes: string[]; tree: Group }>();
  const files = unzipSync(await readSource('kanjivg'), { filter: ({ name }) => name.endsWith('.svg') });
  for (const [file, bytes] of Object.entries(files)) {
    const char = String.fromCodePoint(parseInt(file.split('/').at(-1)!, 16));
    if (wanted && !wanted.has(char)) continue;
    const doc = parseDocument(Buffer.from(bytes).toString(), { xmlMode: true });
    const paths = DomUtils.findOne((n) => n.attribs.id?.startsWith('kvg:StrokePaths_'), doc.children);
    const group = paths?.children.filter(isTag).find((n) => n.name === 'g');
    if (!group) throw new Error('Missing stroke group in ' + file);
    const strokes: string[] = [];
    const tree = strokeGroup(group, strokes);
    result.set(char, { strokes, tree });
  }
  return result;
}
