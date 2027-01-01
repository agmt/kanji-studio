import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pageSection, readingsOnPage, wiktionaryPages } from './wiktionary-pages.ts';

const kana = (...known: string[]) => (reading: string) => known.includes(reading) ? reading : '';
const reader = (word: string, page: string, ...known: string[]) => {
  const section = pageSection(page, word, kana(...known));
  return (gloss: string) => readingsOnPage(section, gloss);
};

test('a meaning takes the reading named above it in the Japanese section', () => {
  const read = reader('市場', [
    '= {{-zh-}} =', "'''市場''' (いちば)", '# [[bazar]]', '= {{-ja-}} =', '==Substantivo==',
    "'''市場''' (いちば, ''ichiba'')", '# [[mercado]]; [[feira|feiras]] {{escopo|x}}', '#* 市場で (しじょう)', '# venda',
    '==Substantivo==', "'''市場''' (しじょう)", '# bolsa de valores',
  ].join('\n'), 'いちば', 'しじょう');
  assert.deepEqual(read('mercado; feiras'), ['いちば']);
  assert.deepEqual(read('venda'), ['いちば']);
  assert.deepEqual(read('bolsa de valores'), ['しじょう']);
  assert.deepEqual(read('bazar'), []);
});

test('a German page numbers its meanings after a colon', () => {
  const read = reader('市', '== 市 ({{Sprache|Japanisch}}) ==\n=== Substantiv ===\n(いち, ichi)\n:[1] [[Markt]], [[Messe]]', 'いち', 'し');
  assert.deepEqual(read('Markt, Messe'), ['いち']);
});

test('a new heading, a name and a list of all readings do not pass a reading on', () => {
  const read = reader('中', [
    '== {{-ja-}} ==', '* kun: {{ja-readings|kun=なか}}', '# dentro', '=== A ===', '(なか)', '# centro',
    '=== B ===', '# metà', '=== C ===', '(なか)', '(あたる)', '# Ataru',
  ].join('\n'), 'なか');
  assert.deepEqual(['dentro', 'centro', 'metà', 'Ataru'].map(read), [[], ['なか'], [], []]);
});

test('a heading with two readings stays open, and a repeated meaning goes to each reading', () => {
  const read = reader('主', [
    '== {{-ja-}} ==', '(おも)', '(ぬし)', '# capo', '=== A ===', '(おも)', '# padrone', '=== B ===', '(ぬし)', '# padrone',
  ].join('\n'), 'おも', 'ぬし');
  assert.deepEqual(read('capo'), []);
  assert.deepEqual(read('padrone'), ['おも', 'ぬし']);
});

test('a Russian page keeps the reading across its headings, but not on a page about a character', () => {
  const page = '= {{-ja-}} =\n=== Произношение ===\nいちば\n=== Значение ===\n# [[рынок]]';
  assert.deepEqual(reader('市場', page, 'いちば')('рынок'), ['いちば']);
  assert.deepEqual(reader('市', '{{ja-readings2|し}}\n' + page, 'いちば')('рынок'), []);
});

test('pages come from Wiktionary in groups of 50 and only once', async (t: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), 'pages-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const cache = join(dir, 'dump/pt.json');
  const words = Array.from({ length: 51 }, (_, i) => 'w' + i);
  const request = t.mock.fn(async (_edition: string, { titles }: Record<string, string>, _project?: string) => ({ query: { pages:
    titles.split('|').map((title) => title === 'w0' ? { title, missing: true }
      : { title, revisions: [{ slots: { main: { content: 'text of ' + title } } }] }) } }));
  const pages = await wiktionaryPages('pt', words, cache, request as never);
  assert.equal(pages.w0, '');
  assert.equal(pages.w50, 'text of w50');
  assert.deepEqual(request.mock.calls.map(({ arguments: [edition, { titles }, project] }) => [edition, titles.split('|').length, project]),
    [['pt', 50, 'wiktionary'], ['pt', 1, 'wiktionary']]);
  assert.deepEqual(await wiktionaryPages('pt', words, cache, request as never), pages);
  assert.deepEqual(await wiktionaryPages('pt', ['w50'], cache, request as never), { w50: 'text of w50' });
  assert.equal(request.mock.callCount(), 2);
  await assert.rejects(wiktionaryPages('pt', ['x'], cache, (async () => ({ query: { pages: [] } })) as never), /No Wiktionary page for x in pt/);
});
