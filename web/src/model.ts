export type Language = keyof typeof languages;
export type Mode = 'recognition' | 'reading' | 'writing';
export type Meanings = Partial<Record<Language, string[]>>;
export type Kanji = {
  char: string;
  batch?: string;
  frequency?: number;
  jlpt?: number;
  grade: number;
  strokes: number;
  meanings: Meanings;
  on: string[];
  kun: string[];
};
export type Word = {
  id: string;
  text: string;
  frequency?: number;
  kana: string;
  meanings: Meanings;
  glossary?: Language[];
};
export type ComponentEntry = Pick<Kanji, 'meanings' | 'on' | 'kun'> & { examples: Word[] };
export type Part = {
  entry?: string;
  name: string;
  first: number;
  last: number;
  position: string | null;
  radical: boolean;
};
export type Detail = {
  paths: string[];
  parts: Part[];
  examples: Word[];
  entries: Record<string, ComponentEntry>;
};
export const listNames = {
  school: 'School years', jlpt: 'JLPT levels', custom: 'Custom lists',
  repetition: 'Repetition', all: 'All',
};
export type Settings = {
  list: keyof typeof listNames;
  jlpt: number;
  customList: string;
  customLists: { name: string; kanji: string }[];
  kanjiStyle: 'normal' | 'seal' | 'mincho';
  endpointPrecision: number;
  formPrecision: number;
  language: Language;
  grade: number;
  recognition: 'kanji' | 'words';
  readingType: 'kun' | 'on';
  reading: 'choice' | 'type';
  prompt: 'meaning' | 'reading' | 'both';
};
export type Review = {
  id: string;
  date: string;
  mode: Mode;
  text: string;
  correct: boolean;
  drawingQuality?: number;
  language: Language;
};
export const defaults: Settings = {
  list: 'school',
  jlpt: 5,
  customList: '',
  customLists: [],
  kanjiStyle: 'normal',
  endpointPrecision: 50,
  formPrecision: 85,
  language: 'en',
  grade: 1,
  recognition: 'kanji',
  readingType: 'kun',
  reading: 'choice',
  prompt: 'both',
};
export const languages = {
  en: 'English', ar: 'العربية', ca: 'Català', de: 'Deutsch', es: 'Español', fr: 'Français',
  gl: 'Galego', hu: 'Magyar', id: 'Bahasa Indonesia', it: 'Italiano', mk: 'Македонски',
  ms: 'Bahasa Melayu', pt: 'Português', ru: 'Русский', th: 'ไทย', tt: 'Татарча', uk: 'Українська',
};
export function resolveMeanings(meanings: Meanings, preferred: Language) {
  const language = meanings[preferred]?.length ? preferred : 'en';
  return { language, values: meanings[language] ?? [] };
}
export const modeNames = { recognition: 'Recognition', reading: 'Reading', writing: 'Writing' };
export const gradeName = (grade: number) =>
  grade === 0 ? 'All grades' : grade === 8 ? 'Secondary school' : 'Grade ' + grade;
export function listName(settings: Settings) {
  switch (settings.list) {
    case 'school': return gradeName(settings.grade);
    case 'jlpt': return 'JLPT N' + settings.jlpt;
    case 'custom': return settings.customList || 'Custom lists';
    default: return listNames[settings.list];
  }
}
export const readings = (k: Kanji) => [...k.on, ...k.kun];
export const cleanKana = (s: string) =>
  s
    .normalize('NFKC')
    .trim()
    .replace(/[.\-・]/g, '')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const prettyKana = (s: string) => s.replace(/[.\-]/g, '');
declare const __DICTIONARY_REVISION__: string;

export function dictionaryUrl(path: string) {
  const url = './data/' + path;
  return path.startsWith('batches/') ? url : url + '?v=' + __DICTIONARY_REVISION__;
}

export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(dictionaryUrl(path));
  if (!res.ok) throw new Error('The study data could not be loaded.');
  return res.json();
}
const detailCache = new Map<string, Promise<Detail>>();
function singleDetail(c: string) {
  if (!detailCache.has(c)) {
    detailCache.set(
      c,
      getJson<Detail>('kanji/' + c.codePointAt(0)!.toString(16) + '.json').catch((error) => {
        detailCache.delete(c);
        throw error;
      })
    );
  }
  return detailCache.get(c)!;
}
const batchCache = new Map<string, Promise<Record<string, Detail> | undefined>>();

export function studyBatches(kanji: Kanji[], cards: string[]) {
  const needed = new Set(cards.join(''));
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const { char, batch } of kanji) {
    if (!batch || !needed.has(char) || detailCache.has(char)) continue;
    if (seen.has(batch)) shared.add(batch);
    seen.add(batch);
  }
  return shared;
}

export async function getDetail(char: string, batch?: string, grouped = false): Promise<Detail> {
  if (!batch || detailCache.has(char)) return singleDetail(char);
  let request = batchCache.get(batch);
  if (!request && grouped) {
    request = getJson<Record<string, Detail>>('batches/' + batch + '.json').catch(() => {
      batchCache.delete(batch);
      return undefined;
    });
    batchCache.set(batch, request);
  }
  if (request) {
    // Single-entry URLs also work across deployments with a stale index.
    const entries = await request;
    if (entries?.[char]) return entries[char];
  }
  return singleDetail(char);
}
export function dayKey(d: Date) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');
}
export const todayCount = (reviews: Review[]) =>
  reviews.filter((r) => dayKey(new Date(r.date)) === dayKey(new Date())).length;
export function reviewPoints(review: Review) {
  if (review.mode === 'writing' && review.drawingQuality !== undefined) return review.drawingQuality;
  return review.correct ? 100 : 0;
}

export function knowledgeByPrompt(reviews: Review[], mode: Mode, language: Language) {
  const scores = new Map<string, { total: number; attempts: number; solved: boolean }>();
  for (const review of reviews) {
    if (review.mode !== mode || review.language !== language) continue;
    const score = scores.get(review.text) ?? { total: 0, attempts: 0, solved: false };
    score.total += reviewPoints(review);
    score.attempts++;
    score.solved ||= review.correct || (mode === 'writing' && review.drawingQuality !== undefined);
    scores.set(review.text, score);
  }
  return scores;
}

export const accuracy = (reviews: Review[]) =>
  reviews.length
    ? Math.round((100 * reviews.filter((r) => r.correct).length) / reviews.length) + '%'
    : '—';
export const go = (route: string) => {
  window.location.hash = '/' + route;
};
