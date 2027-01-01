import test from 'node:test';
import assert from 'node:assert/strict';
import { type KaikkiRecord, selectEntries } from './import-kaikki.ts';
import { HEADER, dictionaries, entryFinder, matchWords } from './wiktionary-words.ts';

const entry = (id: string, gloss: string, { reading = 'かざん', common = false, partOfSpeech = ['n'], misc = [] as string[], senses = 1 } = {}) => ({
  id, kanji: [{ text: '火山', common }], kana: [{ text: reading, common, appliesToKanji: ['*'] }],
  sense: Array(senses).fill({ appliesToKanji: ['*'], appliesToKana: ['*'], misc, partOfSpeech, gloss: [{ text: gloss }] }),
});
const finder = (...words: ReturnType<typeof entry>[]) => entryFinder(words, [['word', 'reading']]);
const noReading = (...glosses: string[]) => new Map([['火山', new Map([['', glosses]])]]);
const volcano = entry('1', 'volcano');
const record = (...glosses: string[]) => ({ word: '火山', lang_code: 'ja', senses: [{ glosses }] });
const french = { lang_code: 'fr', word: 'volcan' };
const russian = { lang_code: 'ru', word: 'вулкан' };
const extract = async (records: KaikkiRecord[], edition: string, find = finder(volcano)) => {
  const languages = new Set(edition === 'ja' ? ['fr', 'ru'] : [edition]);
  const result = await selectEntries(records, edition, languages, find);
  assert.equal(result.size, 1);
  return Object.fromEntries([...result.get('火山')!].map(([lang, readings]) =>
    [lang, Object.fromEntries([...readings].map(([reading, glosses]) => [reading, [...glosses]]))]));
};
const read = (reading: string, ...glosses: string[]) => ({ ...record(...glosses), forms: [{ form: '火山' }, { form: reading }] });

test('only target spellings, Japanese entries and the expected script contribute definitions', async () => {
  const records = [record('Homo sapiens', 'вулкан', 'вулкан', 'ひと', '* Grade : Niveau 9 * Code JIS X 0208 : 367A'),
    { ...record('гора'), lang_code: 'zh' }, { ...record('гора'), word: '山' }];
  assert.deepEqual(await extract(records, 'ru'), { ru: { '': ['вулкан'] } });
  assert.deepEqual(await extract(records, 'fr'), { fr: { '': ['Homo sapiens'] } });
});

test('a meaning of any length is kept whole', async () => {
  const long = 'гора, '.repeat(100) + 'вулкан';
  assert.deepEqual(await extract([record(long)], 'ru'), { ru: { '': [long] } });
});

test('the Japanese edition supplies translations only', async () => {
  const translations = [french, russian, { lang_code: 'en', word: 'volcano' }];
  assert.deepEqual(await extract([{ ...record('定義'), translations }], 'ja'), { fr: { '': ['volcan'] }, ru: { '': ['вулкан'] } });
});

test('records can agree or supply separate languages', async () => {
  const records = [[french], [french, russian]].map((translations) => ({ ...record(), translations }));
  assert.deepEqual(await extract(records, 'ja'), { fr: { '': ['volcan'] }, ru: { '': ['вулкан'] } });
});

test('records of one word combine their meanings and other readings stay apart', async () => {
  const find = finder(volcano, entry('2', 'fire mountain', { reading: 'ヒヤマ' }));
  const records = [read('かざん', 'volcan'), read('かざん', 'mont', 'volcan'), read('ひやま', 'montagne'), record('cratère')];
  assert.deepEqual(await extract(records, 'fr', find),
    { fr: { かざん: ['volcan', 'mont'], ヒヤマ: ['montagne'], '': ['cratère'] } });
});

test('readings come from ruby text and from verbs with する', async () => {
  const ruby = { ...record('volcan'), forms: [{ form: '火山', ruby: [['火', 'か'], ['山', 'ざん']] }] };
  assert.deepEqual(await extract([ruby], 'fr'), { fr: { かざん: ['volcan'] } });
  assert.deepEqual(await extract([read('かざんする', 'entrer en éruption')], 'fr'), { fr: { かざん: ['entrer en éruption'] } });
});

test('a Spanish record gives its reading as another writing in the sound list', async () => {
  const spanish = { ...record('volcán'), sounds: [{ alternative: 'カザン' }] };
  assert.deepEqual(await extract([spanish], 'es'), { es: { かざん: ['volcán'] } });
});

test('a date before the meaning is not part of the meaning', async () => {
  const thai = ['[from 734] แผ่นดินไหว', '[ตั้งแต่ ค.ศ. 1807] ร้าน', '[720–???] ภูเขา'];
  assert.deepEqual(await extract([record(...thai)], 'th'), { th: { '': ['แผ่นดินไหว', 'ร้าน', 'ภูเขา'] } });
  assert.deepEqual(await extract([record('[синтоистский] храм')], 'ru'), { ru: { '': ['[синтоистский] храм'] } });
});

test('a reading that JMdict lacks supplies a meaning only if nothing else does', async () => {
  const other = read('ほやま', 'cratère');
  assert.deepEqual(await extract([other], 'fr'), { fr: { '': ['cratère'] } });
  assert.deepEqual(await extract([other, read('かざん', 'volcan')], 'fr'), { fr: { かざん: ['volcan'] } });
  const name = { ...read('ほやま', 'Nom de famille'), pos: 'name' };
  assert.deepEqual(await extract([name, record('volcan')], 'fr'), { fr: { '': ['volcan'] } });
  assert.equal((await selectEntries([name], 'fr', new Set(['fr']), finder(volcano))).size, 0);
});

test('a translation from the Japanese edition stays with the main entry', async () => {
  const find = finder(volcano, entry('2', 'fire mountain', { reading: 'ひやま' }));
  const translated = (reading: string) => [{ ...read(reading), translations: [french] }];
  assert.deepEqual(await extract(translated('かざん'), 'ja', find), { fr: { かざん: ['volcan'] } });
  assert.deepEqual(await extract(translated('ひやま'), 'ja', find), { fr: { '': ['volcan'] } });
});

test('a spelling with several entries keeps its meanings under one main entry', () => {
  // Each entry wins over the ones before it: in use, common, not only an affix, more senses.
  const ranked = [
    entry('1', 'old', { misc: ['arch'], common: true, senses: 9 }), entry('2', 'suffix', { partOfSpeech: ['suf'], senses: 8 }),
    entry('3', 'rarer'), entry('4', 'more senses', { senses: 2 }), entry('5', 'counter', { common: true, partOfSpeech: ['ctr'], senses: 7 }),
    entry('6', 'common', { common: true }), entry('7', 'common, more senses', { common: true, senses: 2 }),
  ];
  for (let i = 1; i <= ranked.length; i++) {
    assert.equal(finder(...ranked.slice(0, i))('火山')!.id, String(i));
    assert.equal(finder(...ranked.slice(0, i).reverse())('火山')!.id, String(i));
  }
});

test('meanings follow their reading, and the main entry also takes those without one', () => {
  const find = finder(volcano, entry('2', 'fire mountain', { reading: 'ひやま' }));
  const readings = new Map([['', ['cratère', 'volcan']], ['ひやま', ['montagne']], ['かざん', ['volcan']], ['ほやま', ['nom']]]);
  const found = matchWords(new Map([['火山', readings]]), 'fr', find).get('火山')!;
  assert.deepEqual(Object.fromEntries(found), { 1: ['volcan', 'cratère'], 2: ['montagne'] });
});

test('a reviewed reading replaces the default main entry and must identify one entry', () => {
  const words = [entry('1', 'volcano', { common: true }), entry('2', 'fire mountain', { reading: 'ひやま' })];
  const main = (reading: string) => entryFinder(words, [['word', 'reading'], ['火山', reading]])('火山')!.id;
  assert.equal(main('ひやま'), '2');
  assert.throws(() => main('ほやま'), /Review main reading ほやま for 火山/);
  words.push(entry('3', 'another', { reading: 'ひやま' }));
  assert.throws(() => main('ひやま'), /Review main reading/);
});

test('corrections require the main entry and the original wording', () => {
  const patch = { jmdict_id: '1', spelling: '火山', original: null, replacement: ['вулкан'],
    upstream: 'https://ru.wiktionary.org/wiki/火山', reason: 'Missing from the release.' };
  const find = finder(volcano);
  assert.deepEqual(matchWords(new Map(), 'ru', find, [patch]).get('火山')!.get('1'), ['вулкан']);
  assert.throws(() => matchWords(noReading('вулкан'), 'ru', find, [patch]), /Review stale ru correction/);
  assert.throws(() => matchWords(new Map(), 'ru', find, [patch, patch]), /Ambiguous/);
  assert.throws(() => matchWords(new Map(), 'ru', find, [{ ...patch, reason: '' }]), /Incomplete/);
});

test('the proper name filter depends on both edition and dictionary entry', () => {
  const match = (lang: string, gloss: string, ...glosses: string[]) =>
    matchWords(noReading(...glosses), lang, finder(entry('1', gloss))).get('火山')!.get('1');
  assert.deepEqual(match('ru', 'volcano', 'Кадзан', 'вулкан'), ['вулкан']);
  assert.deepEqual(match('ru', 'Kazan', 'Кадзан', 'вулкан'), ['Кадзан', 'вулкан']);
  assert.deepEqual(match('fr', 'volcano', 'Volcan'), ['Volcan']);
});

test('definitions and translations remain separate', () => {
  const rows = [HEADER, ['ja', '火山', 'かざん', 'volcan'], ['fr', '火山', '', 'Volcan.']];
  const { defined, translated } = dictionaries(rows, { fr: {}, ja: {} }, 'fr');
  assert.deepEqual(defined.get('火山'), new Map([['', ['Volcan.']]]));
  assert.deepEqual(translated.get('火山'), new Map([['かざん', ['volcan']]]));
  assert.throws(() => dictionaries(rows, { fr: {}, es: {}, ja: {} }, 'es'), /Unexpected Kaikki source/);
});
