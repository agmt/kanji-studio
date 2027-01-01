import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { query } from './import-wikipedia.ts';
import { hiragana, readJson } from './sources.ts';

type Pages = { query: { pages: { title: string; missing?: boolean; revisions?: { slots: { main: { content: string } } }[] }[] } };
export type Section = { meaning: string; readings: string[] }[];

const JAPANESE = /-ja-|[|{]ja\b|Japon[êe]s|Japanisch|Bahasa Jep|ญี่ปุ่น/;
// These lines list every reading of the character, not the reading of one word.
const ALL_READINGS = /yomi|readings|kanjitab|kanji\.tab|nanori|Sinogramma|Lesung/i;
// A heading starts another word, but a Russian page puts the reading and the meanings of one word under separate headings.
const NEW_WORD = /^\{\{-|^=(?!.*\p{Script=Cyrillic})/u;
const MEANING = /^\s*(?:#+(?![*:])|:\[\d+[a-z]?\])\s*(.*)/;

const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}]/gu, '');

function plain(text: string) {
  let result = text, before;
  do result = (before = result).replace(/\{\{[^{}]*\}\}/g, ''); while (result !== before);
  return letters(result.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/<[^>]*>/g, ''));
}

function* japaneseLines(page: string) {
  let level = 0;
  for (const line of page.split('\n')) {
    const heading = line.match(/^(=+)[^=].*?\1\s*$/)?.[1].length;
    if (heading && (!level || heading <= level)) level = JAPANESE.test(line) ? heading : 0;
    if (level) yield line;
  }
}

// Wiktionary pages name the reading in kana above the meanings that belong to it.
export function pageSection(page: string, word: string, resolve: (kana: string) => string): Section {
  // A Russian page about a character puts one reading above all its meanings, so that reading proves nothing.
  if (page.includes('{{-ja-}}') && page.includes('{{ja-readings2')) return [];
  const section: Section = [];
  let readings: string[] = [], heading = false;
  for (const line of japaneseLines(page)) {
    const meaning = line.match(MEANING)?.[1];
    if (meaning !== undefined) {
      section.push({ meaning: plain(meaning), readings });
      heading = false;
      continue;
    }
    if (/^\s*[#:*]+[*:]/.test(line) || ALL_READINGS.test(line)) continue;
    const kana = line.replaceAll(word, '').match(/[ぁ-ゖァ-ヺー]+/g) ?? [];
    const fitting = kana.map((k) => resolve(hiragana(k))).filter(Boolean);
    if (fitting.length) readings = [...new Set([...heading ? readings : [], ...fitting])];
    else if (kana.length || NEW_WORD.test(line)) readings = [];
    heading = fitting.length > 0;
  }
  return section;
}

export function readingsOnPage(section: Section, gloss: string) {
  const text = letters(gloss);
  const matches = section.filter(({ meaning }) => meaning === text
    || (Math.min(meaning.length, text.length) > 3 && (meaning.includes(text) || text.includes(meaning))));
  return matches.every(({ readings }) => readings.length === 1) ? [...new Set(matches.map(({ readings }) => readings[0]))] : [];
}

export async function wiktionaryPages(edition: string, words: string[], cache: string, request = query) {
  const pages: Record<string, string> = existsSync(cache) ? readJson(cache) : {};
  const wanted = words.filter((word) => !Object.hasOwn(pages, word));
  for (let start = 0; start < wanted.length; start += 50) {
    const titles = wanted.slice(start, start + 50);
    const { query: found } = await request<Pages>(edition, {
      action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: titles.join('|'),
    }, 'wiktionary');
    for (const title of titles) {
      const page = found.pages.find((p) => p.title === title);
      if (!page?.missing && !page?.revisions) throw new Error('No Wiktionary page for ' + title + ' in ' + edition);
      pages[title] = page.revisions?.[0].slots.main.content ?? '';
    }
    mkdirSync(dirname(cache), { recursive: true });
    writeFileSync(cache, JSON.stringify(pages));
  }
  return Object.fromEntries(words.map((word) => [word, pages[word]]));
}
