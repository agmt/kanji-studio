// Reproduce the coverage measurements and sample entry in docs/data-sources.md.
import { gzipSync } from 'node:zlib';
import { parse } from 'csv-parse/sync';
import { type Group, JOYO_GRADES, glyphs, readSource, zippedJson } from './sources.ts';

const EXAMPLE = '電';
const dictionary = new Map((await zippedJson('kanjidic2')).characters.map((record) => [record.literal, record]));
const { kanji: krad } = await zippedJson('kradfile');
const { radicals: radk } = await zippedJson('radkfile');
const { words } = await zippedJson('jmdict');
const drawings = await glyphs();
const alive: Record<string, string>[] = parse(await readSource('kanjialive'), { bom: true, columns: true });
const all = [...dictionary.keys()];
const grade = (c: string) => dictionary.get(c)!.misc.grade ?? 0;
const joyo = all.filter((c) => JOYO_GRADES.has(grade(c))).sort();
const names = all.filter((c) => [9, 10].includes(grade(c)));
const groups = (c: string) => dictionary.get(c)!.readingMeaning?.groups ?? [];
const readings = (c: string) => groups(c).flatMap((g) => g.readings);
const meanings = (c: string) => groups(c).flatMap((g) => g.meanings);
const count = <T>(values: T[], predicate: (value: T) => unknown) => values.filter(predicate).length;
const missing = (c: string) => !drawings.has(c);

function frequency<T>(values: T[]) {
  return Object.fromEntries([...Map.groupBy(values, (v) => v)].map(([key, rows]) => [key, rows.length]));
}

console.log('\nKANJIDIC2');
console.log('Characters', all.length, 'jōyō', joyo.length, 'kyōiku', count(joyo, (c) => grade(c) <= 6), 'jinmeiyō', names.length);
console.log('Jōyō with meanings by language', frequency(joyo.flatMap((c) => [...new Set(meanings(c).map((m) => m.lang))])));
const ranked = (c: string) => dictionary.get(c)!.misc.frequency;
console.log('Newspaper ranks', count(all, ranked), 'jōyō among them', count(joyo, ranked));
console.log('Pre-2010 JLPT levels', frequency(all.map((c) => dictionary.get(c)!.misc.jlptLevel).filter(Boolean)));

function* groupsOf(node: Group): Generator<Group> {
  for (const child of node.children) {
    if ('stroke' in child) continue;
    yield child;
    yield* groupsOf(child);
  }
}

console.log('\nKanjiVG');
const isCjk = (c: string) => /[\u3400-\u9fff\uf900-\ufaff\u{20000}-\u{10ffff}]/u.test(c);
console.log('Files', drawings.size, 'kanji', count([...drawings.keys()], isCjk));
console.log('Missing jōyō', count(joyo, missing), 'missing jinmeiyō', count(names, missing), names.filter(missing).sort().join(''));
const present = joyo.filter((c) => !missing(c));
const different = present.filter((c) => drawings.get(c)!.strokes.length !== dictionary.get(c)!.misc.strokeCounts[0]);
console.log('Jōyō with differing primary stroke count', different.length);
for (const c of different) console.log(c, 'KanjiVG', drawings.get(c)!.strokes.length, 'KANJIDIC2', dictionary.get(c)!.misc.strokeCounts);
const used = new Set();
let split = 0, phonetic = 0;
for (const c of present) {
  const { tree } = drawings.get(c)!;
  const parts = [...groupsOf(tree)];
  const elements = parts.filter((p) => p.element && p.element !== c);
  if (elements.length) split++;
  for (const p of elements) used.add(p.element);
  if (tree.phon || parts.some((p) => p.phon)) phonetic++;
}
console.log('Split into named components', split, 'of', present.length, 'distinct components', used.size,
  'jōyō components', count(joyo, (c) => used.has(c)), 'with phonetic groups', phonetic);
console.log('\nKRADFILE entries', Object.keys(krad).length, 'missing jōyō', count(joyo, (c) => !krad[c]),
  'RADKFILE elements', Object.keys(radk).length);

const common = new Map(joyo.map((c) => [c, new Set<string>()]));
let commonWords = 0;
for (const word of words) {
  const forms = word.kanji.filter((form) => form.common);
  if (forms.length || word.kana.some((k) => k.common)) commonWords++;
  for (const form of forms)
    for (const c of form.text) common.get(c)?.add(word.id);
}
const counts = [...common.values()].map((ids) => ids.size).sort((a, b) => a - b);
const middle = Math.floor(counts.length / 2);
console.log('\nJMdict entries', words.length, 'marked common', commonWords);
console.log('Common words per jōyō, median', (counts[middle] + counts.at(-middle - 1)!) / 2,
  'none', count(counts, (n) => !n), 'fewer than three', count(counts, (n) => n < 3));
console.log('\nKanji alive', alive.length, 'all jōyō', alive.every((row) => common.has(row.kanji)), Object.keys(alive[0]));

function compact(node: Group['children'][number]): unknown {
  return 'stroke' in node ? node.stroke : [node.element ?? '', node.children.map(compact)];
}
const byId = new Map(words.map((w) => [w.id, w]));
const records: Record<string, {
  strokes: string[]; tree: unknown; meanings: string[]; on: string[]; kun: string[]; words: string[][];
}> = {};
for (const c of joyo) {
  const sample = [...common.get(c)!].sort((a, b) => Number(a) - Number(b)).slice(0, 10).map((id) => {
    const w = byId.get(id)!;
    return [w.kanji[0].text, w.kana[0].text, w.sense.flatMap((s) => s.gloss)[0]?.text ?? ''];
  });
  const reading = (type: string) => readings(c).filter((r) => r.type === type).map((r) => r.value);
  const drawing = drawings.get(c)!;
  records[c] = { strokes: drawing.strokes, tree: compact(drawing.tree),
    meanings: meanings(c).filter((m) => m.lang === 'en').map((m) => m.value),
    on: reading('ja_on'), kun: reading('ja_kun'), words: sample };
}
const gzipSize = (data: unknown) => gzipSync(JSON.stringify(data), { level: 9 }).length;
console.log('\nOffline bundle estimate with ten common words at most');
const strokes = Object.fromEntries(joyo.map((c) => [c, records[c].strokes]));
console.log('Records', Buffer.byteLength(JSON.stringify(records)), 'bytes, gzip', gzipSize(records));
// The survey measures the paths-only file with ASCII-escaped character keys.
const paths = JSON.stringify(strokes).replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
console.log('Strokes', paths.length, 'bytes, gzip', gzipSync(paths, { level: 9 }).length);
const perFile = Object.values(records).reduce((n, record) => n + gzipSize(record), 0);
console.log('Separate gzip files', perFile, 'average', Math.floor(perFile / joyo.length));

function show(node: Group, indent: string) {
  node.children.forEach((child, i) => {
    const last = i === node.children.length - 1;
    const branch = indent + (last ? '└─' : '├─');
    if ('stroke' in child) return console.log(branch, 'stroke', child.stroke, child.type);
    const notes = (['part', 'position', 'radical', 'phon'] as const).filter((k) => child[k]).map((k) => k + ' ' + child[k]);
    console.log(branch, child.element ?? '(group)', notes.join(', '), 'strokes', child.first + '-' + child.last);
    show(child, indent + (last ? '   ' : '│  '));
  });
}

const entry = dictionary.get(EXAMPLE)!;
const sample = records[EXAMPLE];
console.log('\nExample', EXAMPLE, 'grade', grade(EXAMPLE), 'strokes', entry.misc.strokeCounts,
  'frequency', entry.misc.frequency, 'radical', entry.radicals[0].value);
console.log('Meanings', sample.meanings, 'on', sample.on, 'kun', sample.kun,
  'other readings', readings(EXAMPLE).filter((r) => ['pinyin', 'korean_h', 'vietnam'].includes(r.type)).map((r) => r.value));
console.log('KanjiVG tree, strokes', sample.strokes.length);
show(drawings.get(EXAMPLE)!.tree, '  ');
console.log('KRADFILE elements', krad[EXAMPLE]);
const rain = radk['雨'].kanji;
console.log('RADKFILE characters with 雨', rain.length, 'jōyō', joyo.filter((c) => rain.includes(c)).join(''));
const row = alive.find((r) => r.kanji === EXAMPLE)!;
console.log('Kanji alive radical', row.radical, row.rad_name_ja, row.rad_name, row.rad_meaning, row.rad_position_ja, row.rad_position);
console.log('JMdict common words', common.get(EXAMPLE)!.size, sample.words.slice(0, 6));
