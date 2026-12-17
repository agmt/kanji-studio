import { isTag, type Element } from 'domhandler';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { parseDocument, DomUtils } from 'htmlparser2';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';

export type Pin = { url: string; sha256: string };
export type Editions = Record<string, { files: Pin[]; dump: string }>;
export type Page = { title: string; revision: number } &
  ({ kanji: string } | { character: string; meaning: string });
export type Instructions = Record<string, Page[]>;

// Fields read from the pinned jmdict-simplified archives.
export type DictionaryWord = {
  id: string;
  kanji: { text: string; common: boolean }[];
  kana: { text: string; common: boolean; appliesToKanji: string[] }[];
  sense: { appliesToKanji: string[]; appliesToKana: string[]; misc: string[]; gloss: { text: string }[] }[];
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
export const sha256 = (bytes: string | Uint8Array) => createHash('sha256').update(bytes).digest('hex');
export const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8'));
export const readTable = (path: string): string[][] => parse(readFileSync(path), { delimiter: '\t' });
export const table = (rows: string[][]) => stringify(rows, { delimiter: '\t', record_delimiter: '\n' });
export const isMain = (url: string) => process.argv[1] && resolve(process.argv[1]) === fileURLToPath(url);

export const JMDICT_SIMPLIFIED = '3.6.2+20261208010459';
export const KANJIVG = '20260714';
export const KANJI_ALIVE = 'e1e24d39fc43e839948a8c7e99743b0994dedad5';
const jms = `https://github.com/scriptin/jmdict-simplified/releases/download/${JMDICT_SIMPLIFIED}`;
export const SOURCES = {
  'kanjidic2': {
    url: `${jms}/kanjidic2-all-${JMDICT_SIMPLIFIED}.json.zip`,
    sha256: 'b93c9f3919602be03f027b441c8bbd3c5bd6a07af38b4756034257c4070a3654',
  },
  'kradfile': {
    url: `${jms}/kradfile-${JMDICT_SIMPLIFIED}.json.zip`,
    sha256: 'f320b422821d2a808a0c8eb0d1134f2e37d0a62689c2d5f43a45d5a8c9407cf2',
  },
  'radkfile': {
    url: `${jms}/radkfile-${JMDICT_SIMPLIFIED}.json.zip`,
    sha256: '93ce14a5ac5b0490f6f50a7e849a97db0aad3f7a9575d0a947548a1812f45f23',
  },
  'jmdict': {
    url: `${jms}/jmdict-eng-${JMDICT_SIMPLIFIED}.json.zip`,
    sha256: '7588faf8783b5b99f3b8da6c0e2a6219038e38369081c36a25c81b1a58bbfa32',
  },
  'kanjivg': {
    url: `https://github.com/KanjiVG/kanjivg/releases/download/r${KANJIVG}/kanjivg-${KANJIVG}-main.zip`,
    sha256: 'b5df6cd2bc249dd49b8041eb99e38ba9f8dc6b9ea57962a80084b4a315d1a7fc',
  },
  'kanjialive': {
    url: `https://raw.githubusercontent.com/kanjialive/kanji-data-media/${KANJI_ALIVE}/language-data/ka_data.csv`,
    sha256: '7b463876a0837bfb1f754a4e1bec43617b62f92b9839bbdf060d6ad0d8dbaf65',
  },
  'jlpt': {
    url: `https://raw.githubusercontent.com/davidluzgouveia/kanji-data/00fd7079c3890f430759536f91aa5e854ec0ca4f/kanji-jouyou.json`,
    sha256: 'af98d524ab5abad0233e78451fae4780c573756952e59f3a4104d03c000661d7',
  },
  'word-frequency': {
    url: `https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2016/ja/ja_50k.txt`,
    sha256: '6f734851c4881295d66947e09987ccb17010bb71cd9df7b6e326870c847508d6',
  },
};

export async function checked(name: keyof typeof SOURCES, { cache = CACHE, source = SOURCES[name], request = fetch }: {
  cache?: string; source?: Pin; request?: typeof fetch;
} = {}) {
  const directory = join(cache, name);
  const path = join(directory, source.url.split('/').at(-1)!);
  let data = existsSync(path) && readFileSync(path);
  // A new pin can reuse the old filename. Verify the new bytes before replacing it.
  if (!data || sha256(data) !== source.sha256) {
    const response = await request(source.url);
    if (!response.ok) throw new Error(source.url + ' returned ' + response.status);
    data = Buffer.from(await response.arrayBuffer());
    if (sha256(data) !== source.sha256) throw new Error('Checksum mismatch for ' + name);
    mkdirSync(directory, { recursive: true });
    writeFileSync(path, data);
  }
  console.log(name, source.url, data.length, 'bytes, sha256', source.sha256);
  return data;
}

export async function zippedJson<K extends keyof Archives>(name: K): Promise<Archives[K]> {
  const files = unzipSync(await checked(name));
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
  const files = unzipSync(await checked('kanjivg'), { filter: ({ name }) => name.endsWith('.svg') });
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
