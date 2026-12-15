import test from 'node:test';
import assert from 'node:assert/strict';
import { type KaikkiRecord, selectEntries } from './import-kaikki.ts';
import { HEADER, dictionaries, matchWords, uniqueEntries } from './wiktionary-words.ts';

const entry = (id: string, text: string) => ({ id, kanji: [{ text: '火山' }], sense: [{ gloss: [{ text }] }] });
const volcano = entry('1', 'volcano');
const record = (...glosses: string[]) => ({ word: '火山', lang_code: 'ja', senses: [{ glosses }] });
const french = { lang_code: 'fr', word: 'volcan' };
const russian = { lang_code: 'ru', word: 'вулкан' };
const extract = async (records: KaikkiRecord[], edition: string) => {
  const languages = new Set(edition === 'ja' ? ['fr', 'ru'] : [edition]);
  const result = await selectEntries(records, edition, languages, new Set(['火山']));
  assert.equal(result.size, 1);
  return Object.fromEntries(result.get('火山')!);
};

test('only target spellings, Japanese entries and the expected script contribute definitions', async () => {
  const records = [record('Homo sapiens', 'вулкан', 'вулкан', 'ひと', 'я'.repeat(121)),
    { ...record('гора'), lang_code: 'zh' }, { ...record('гора'), word: '山' }];
  assert.deepEqual(await extract(records, 'ru'), { ru: ['вулкан'] });
  assert.deepEqual(await extract(records, 'fr'), { fr: ['Homo sapiens'] });
});

test('the Japanese edition supplies translations only', async () => {
  const translations = [french, russian, { lang_code: 'en', word: 'volcano' }];
  assert.deepEqual(await extract([{ ...record('定義'), translations }], 'ja'), { fr: ['volcan'], ru: ['вулкан'] });
});

test('records can agree or supply separate languages', async () => {
  const records = [[french], [french, russian]].map((translations) => ({ ...record(), translations }));
  assert.deepEqual(await extract(records, 'ja'), { fr: ['volcan'], ru: ['вулкан'] });
});

test('ambiguous spellings in either dictionary are excluded', async () => {
  assert.equal((await extract([record('volcan'), record('mont')], 'fr')).fr, null);
  const entries = uniqueEntries([volcano, entry('2', 'Kazan')]);
  assert.equal(matchWords(new Map([['火山', ['volcan']]]), 'fr', entries).size, 0);
});

test('corrections require an unambiguous entry and the original wording', () => {
  const patch = { jmdict_id: '1', spelling: '火山', original: null, replacement: ['вулкан'],
    upstream: 'https://ru.wiktionary.org/wiki/火山', reason: 'Missing from the release.' };
  const entries = uniqueEntries([volcano]);
  assert.deepEqual(matchWords(new Map(), 'ru', entries, [patch]).get('火山'), ['вулкан']);
  assert.throws(() => matchWords(new Map([['火山', ['вулкан']]]), 'ru', entries, [patch]), /Review stale ru correction/);
  assert.throws(() => matchWords(new Map(), 'ru', entries, [patch, patch]), /Ambiguous/);
  assert.throws(() => matchWords(new Map(), 'ru', entries, [{ ...patch, reason: '' }]), /Incomplete/);
});

test('the proper name filter depends on both edition and dictionary entry', () => {
  const ru = new Map([['火山', ['Кадзан', 'вулкан']]]);
  assert.deepEqual(matchWords(ru, 'ru', uniqueEntries([volcano])).get('火山'), ['вулкан']);
  assert.deepEqual(matchWords(ru, 'ru', uniqueEntries([entry('1', 'Kazan')])), ru);
  const fr = new Map([['火山', ['Volcan']]]);
  assert.deepEqual(matchWords(fr, 'fr', uniqueEntries([volcano])), fr);
});

test('definitions and translations remain separate', () => {
  const rows = [HEADER, ['ja', '火山', 'fr', 'volcan'], ['fr', '火山', 'fr', 'Volcan.']];
  const { defined, translated } = dictionaries(rows, { fr: {}, ja: {} }, ['fr']);
  assert.deepEqual(defined.fr.get('火山'), ['Volcan.']);
  assert.deepEqual(translated.fr.get('火山'), ['volcan']);
  assert.throws(() => dictionaries(rows, { es: {}, ja: {} }, ['es']), /Unexpected Kaikki source/);
});
