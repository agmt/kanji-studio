import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { hasChildren, isTag, type AnyNode, type Element } from 'domhandler';
import { DomUtils, parseDocument } from 'htmlparser2';
import { type Page, type Instructions, CACHE, JOYO_GRADES, ROOT, isMain, readJson, table, zippedJson } from './sources.ts';
import { LETTERS } from './language-letter-patterns.ts';

type Columns = { character: string; meaning: string; title?: string };
type Alias = { from: string; to: string };
type Revisions = { query: {
  pages: { title: string; revisions?: { revid: number }[] }[];
  normalized?: Alias[]; redirects?: Alias[];
} };
type Infoboxes = { query: { pages: {
  title?: string;
  revisions: { revid: number; slots: { main: { content: string } } }[];
}[] } };
type Request<T> = (language: string, params: Record<string, string>) => Promise<T>;

const DATA = join(ROOT, 'content/wikipedia');
const HTML = join(CACHE, 'wikipedia');
const ENGLISH_FORMS: Record<string, string> = { '䇳': '箋', '頬': '頰', '篭': '籠' };

export async function query<T>(
  language: string, params: Record<string, string>, project = 'wikipedia', request = fetch, wait: (ms: number) => Promise<void> = sleep
): Promise<T> {
  const search = new URLSearchParams({ ...params, format: 'json', formatversion: '2' });
  const url = 'https://' + language + '.' + project + '.org/w/api.php?' + search;
  for (let attempt = 0; ; attempt++) {
    const response = await request(url, {
      headers: { 'User-Agent': 'KanjiStudioData/1.0' }, signal: AbortSignal.timeout(90000),
    });
    if (response.ok) return response.json() as Promise<T>;
    const delay = response.headers.get('retry-after');
    if (response.status !== 429 || attempt === 3 || (delay && !/^\d+$/.test(delay)))
      throw new Error(url + ' returned ' + response.status);
    await wait(1000 * (delay ? Number(delay) : 5 * 2 ** attempt));
  }
}

function strings(node: AnyNode): string[] {
  if (node.type === 'text') return node.data.trim() ? [node.data.trim()] : [];
  return hasChildren(node) ? node.children.flatMap(strings) : [];
}

export function* tableRows(language: string, source: Columns, html: string) {
  const doc = parseDocument(html);
  const notes = DomUtils.findAll((n) => {
    const classes = n.attribs.class?.split(/\s+/) ?? [];
    return (n.name === 'sup' && classes.includes('reference')) || classes.includes('sortkey')
      || classes.includes('mw-editsection') || n.attribs.style?.includes('display:none');
  }, doc.children);
  for (const note of notes) DomUtils.removeElement(note);
  const isTable = (node: Element) => node.name === 'table';
  const cells = (row: Element) => row.children.filter(isTag).filter((n) => n.name === 'th' || n.name === 'td');
  let matched = false;
  for (const element of DomUtils.findAll(isTable, doc.children)) {
    if (DomUtils.findOne(isTable, element.children)) continue;
    const rows = DomUtils.findAll((n) => n.name === 'tr', element.children);
    if (!rows.length) continue;
    const headers = cells(rows[0]).map((cell) => strings(cell).join(' '));
    const chars = headers.keys().filter((i) => headers[i] === source.character || headers[i].startsWith(source.character + ' (')).toArray();
    const meanings = headers.keys().filter((i) => source.meaning.split('|').includes(headers[i])).toArray();
    if (chars.length !== 1 || meanings.length !== 1) continue;
    matched = true;
    const last = Math.max(chars[0], meanings[0]);
    for (const row of rows.slice(1)) {
      const cols = cells(row);
      if (cols.length <= last || cols.slice(0, last + 1).some((c) => (c.attribs.colspan ?? '1') !== '1')) continue;
      let char = strings(cols[chars[0]]).join('');
      // The English list identifies these three variant forms in the adjacent old-form column.
      if (language === 'en' && Object.hasOwn(ENGLISH_FORMS, char)) {
        if (strings(cols[chars[0] + 1]).join('') !== ENGLISH_FORMS[char])
          throw new Error('Review changed Wikipedia variant for ' + char);
        char = ENGLISH_FORMS[char];
      }
      const gloss = strings(cols[meanings[0]]).join(' ');
      if (!LETTERS[language] || LETTERS[language].test(gloss)) yield [char, gloss];
    }
  }
  if (!matched) throw new Error('No character and meaning columns in ' + source.title);
}

async function* tables(language: string, sources: Page[]) {
  for (const source of sources) {
    if (!('character' in source)) throw new Error('Missing table columns for ' + source.title);
    const file = join(HTML, language + '-' + source.revision + '.html');
    if (!existsSync(file)) {
      const { parse } = await query<{ parse: { revid: number; text: string } }>(language, {
        action: 'parse', oldid: String(source.revision), prop: 'text|revid' });
      if (parse.revid !== source.revision) throw new Error('Unexpected revision for ' + source.title);
      writeFileSync(file, parse.text);
    }
    yield* tableRows(language, source, readFileSync(file, 'utf8'));
  }
}

// The French list links individual articles with a labelled kanji and translation.
export async function* frenchInfoboxes(sources: Page[], request: Request<Infoboxes> = query) {
  for (let offset = 0; offset < sources.length; offset += 40) {
    const ids = new Map(sources.slice(offset, offset + 40).map((s) => {
      if (!('kanji' in s)) throw new Error('Missing infobox character for ' + s.title);
      return [s.revision, s.kanji];
    }));
    const { query: result } = await request('fr', { action: 'query', revids: [...ids.keys()].join('|'),
      prop: 'revisions', rvprop: 'ids|content', rvslots: 'main' });
    for (const page of result.pages) {
      const rev = page.revisions[0];
      const text = rev.slots.main.content;
      const char = text.match(/^\|\s*AperçuKanji\s*=\s*([^\n|]+)/im)?.[1].trim();
      const gloss = text.match(/^\|\s*traduction\s*=[ \t]*(.+)$/im)?.[1];
      if (!char || char !== ids.get(rev.revid) || !gloss) throw new Error('Check French infobox in ' + page.title);
      ids.delete(rev.revid);
      yield [char, gloss.replace(/\[\[(?:[^\[\]|]+\|)?([^\[\]]+)\]\]/g, '$1').replaceAll("''", '')];
    }
    if (ids.size) throw new Error('Missing French revisions ' + [...ids.keys()]);
  }
}

export async function latestRevisions(language: string, sources: Page[], request: Request<Revisions> = query) {
  const revisions = new Map<string, number | undefined>();
  for (let offset = 0; offset < sources.length; offset += 40) {
    const titles = sources.slice(offset, offset + 40).map((s) => s.title).join('|');
    const { query: result } = await request(language, { action: 'query', titles, prop: 'revisions', rvprop: 'ids', redirects: '1' });
    for (const page of result.pages) {
      if (!page.revisions?.length) throw new Error('Missing Wikipedia page: ' + language + ' ' + page.title);
      revisions.set(page.title, page.revisions[0].revid);
    }
    for (const alias of [...result.normalized ?? [], ...result.redirects ?? []].reverse())
      revisions.set(alias.from, revisions.get(alias.to));
  }
  return sources.map((source) => {
    const revision = revisions.get(source.title);
    if (!revision) throw new Error('Missing revision for ' + source.title);
    return { ...source, revision };
  });
}

async function main() {
  const target = join(DATA, 'kanji_meanings.tsv');
  const { values: { latest, output } } = parseArgs({ options: {
    latest: { type: 'boolean' }, output: { type: 'string', default: target },
  } });
  if (latest && resolve(output) !== target) throw new Error('--latest updates the tracked table and its instructions together');
  mkdirSync(HTML, { recursive: true });
  const instructions = join(DATA, 'kanji_list_instructions.json');
  const sources = readJson<Instructions>(instructions);
  const languages = Object.keys(sources);
  if (latest) for (const lang of languages) sources[lang] = await latestRevisions(lang, sources[lang]);
  const records = new Map<string, Record<string, string>>();
  for (const { literal, misc } of (await zippedJson('kanjidic2')).characters)
    if (JOYO_GRADES.has(misc.grade)) records.set(literal, {});
  for (const [language, pages] of Object.entries(sources)) {
    const entries = language === 'fr' ? frenchInfoboxes(pages) : tables(language, pages);
    for await (const [char, raw] of entries) {
      const value = raw.trim().replace(/\s+/g, ' ');
      if (!records.has(char) || !value || ['—', '-', '?'].includes(value) || /^test[0-9]+$/.test(value)) continue;
      records.get(char)![language] ??= value;
    }
    if (![...records.values()].some((row) => row[language])) throw new Error('No meanings for ' + language);
  }
  const rows = [...records.keys()].sort().map((char) => [char, ...languages.map((lang) => records.get(char)![lang] ?? '')]);
  writeFileSync(output, table([['kanji', ...languages], ...rows]));
  if (latest) writeFileSync(instructions, JSON.stringify(sources, null, 2) + '\n');
}

if (isMain(import.meta.url)) await main();
