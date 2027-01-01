import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { refresh, reviewedReadings, updateKaikki } from './import-kaikki.ts';
import { type Editions, cachePath, readJson } from './sources.ts';
import { type Find, MEANINGS, entryFinder } from './wiktionary-words.ts';

function workspace(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'kaikki-'));
  t.after(() => rmSync(dir, { recursive: true }));
  return { dir, pins: join(dir, 'kaikki_sources.json') };
}

function setup(t: TestContext) {
  const { dir, pins } = workspace(t);
  const read = (language: string) => readFileSync(join(dir, MEANINGS, language + '.tsv'), 'utf8');
  const tables = () => readdirSync(join(dir, MEANINGS)).map((file) => [file, readFileSync(join(dir, MEANINGS, file), 'utf8')]);
  const languages = new Set(['fr', 'ru']);
  const spellings = new Set(['火山']);
  const word = (text: string) => ({ id: text, kanji: [{ text, common: true }], kana: [], sense: [] });
  const find: Find = (text, fits) => spellings.has(text) && !fits ? word(text) : undefined;
  const sources: Editions = {};
  for (const [edition, gloss] of [['fr', 'volcan'], ['ru', 'вулкан']]) {
    const url = edition + '.gz';
    const record = { word: '火山', lang_code: 'ja', senses: [{ glosses: [gloss] }] };
    writeFileSync(join(dir, url), gzipSync(JSON.stringify(record)));
    sources[edition] = { dump: 'fixture', files: [url] };
  }
  writeFileSync(pins, JSON.stringify(sources));
  async function run() {
    const files: string[] = [];
    await refresh(dir, languages, find, {
      load: (url) => {
        files.push(url);
        return join(dir, url);
      },
      pages: () => assert.fail('These spellings need no Wiktionary page'),
    });
    return files;
  }
  return { dir, pins, read, tables, run, spellings, find, languages };
}

test('every import reads all editions and leaves the source pins untouched', async (t) => {
  const { pins, tables, run } = setup(t);
  const original = readFileSync(pins);
  assert.deepEqual(await run(), ['fr.gz', 'ru.gz']);
  const reviewed = tables();
  assert.deepEqual(reviewed, [
    ['fr.tsv', 'wiktionary\tword\treading\tmeaning\nfr\t火山\t\tvolcan\n'], ['ru.tsv', 'wiktionary\tword\treading\tmeaning\nru\t火山\t\tвулкан\n'],
  ]);
  assert.deepEqual(await run(), ['fr.gz', 'ru.gz']);
  assert.deepEqual(readFileSync(pins), original);
  assert.deepEqual(tables(), reviewed);
});

test('a changed source replaces its previous meanings and preserves other editions', async (t) => {
  const { dir, pins, read, run } = setup(t);
  await run();
  const sources = readJson<Editions>(pins);
  sources.fr.files = ['updated.gz'];
  writeFileSync(pins, JSON.stringify(sources));
  const record = { word: '火山', lang_code: 'ja', senses: [{ glosses: ['volcan actif'] }] };
  writeFileSync(join(dir, 'updated.gz'), gzipSync(JSON.stringify(record)));
  assert.deepEqual(await run(), ['updated.gz', 'ru.gz']);
  assert.match(read('fr'), /fr\t火山\t\tvolcan actif\n/);
  assert.doesNotMatch(read('fr'), /fr\t火山\t\tvolcan\n/);
  assert.match(read('ru'), /ru\t火山\t\tвулкан\n/);
});

test('refresh restores missing rows and applies the current language selection', async (t) => {
  const { dir, tables, run, languages } = setup(t);
  await run();
  const before = tables();
  writeFileSync(join(dir, MEANINGS, 'fr.tsv'), 'wiktionary\tword\treading\tmeaning\n');
  await run();
  assert.deepEqual(tables(), before);
  languages.delete('fr');
  await run();
  assert.deepEqual(tables(), before.filter(([file]) => file !== 'fr.tsv'));
});

test('a supplementary headword is read with its edition', async (t) => {
  const { dir, pins, read, run, spellings } = setup(t);
  await run();
  const sources = readJson<Editions>(pins);
  sources.fr.files.push('extra');
  writeFileSync(pins, JSON.stringify(sources));
  writeFileSync(join(dir, 'extra'), JSON.stringify({ word: '山', lang_code: 'ja', senses: [{ glosses: ['montagne'] }] }));
  spellings.add('山');
  assert.deepEqual(await run(), ['fr.gz', 'extra', 'ru.gz']);
  assert.match(read('fr'), /fr\t山\t\tmontagne/);
});

test('a failed download leaves both reviewed files intact', async (t) => {
  const { dir, pins, tables, run } = setup(t);
  await run();
  const snapshot = () => [tables(), readFileSync(pins)];
  const before = snapshot();
  rmSync(join(dir, 'ru.gz'));
  await assert.rejects(run(), { code: 'ENOENT' });
  assert.deepEqual(snapshot(), before);
});

test('an import without the downloads of the recorded dump asks for an update', async (t) => {
  const { dir, find, languages } = setup(t);
  await assert.rejects(refresh(dir, languages, find), /Missing .*fixture.*fr\.gz\. Run npm run update:dictionaries/);
});

test('an archive without Japanese entries cannot erase reviewed meanings', async (t) => {
  const { dir, tables, run } = setup(t);
  await run();
  const before = tables();
  writeFileSync(join(dir, 'ru.gz'), gzipSync('{"word":"volcano","lang_code":"en"}'));
  await assert.rejects(run(), /No Japanese entries in ru.gz/);
  assert.deepEqual(tables(), before);
});

test('a note that the definition is missing is not a meaning', async (t) => {
  const { dir, pins, read, run, languages } = setup(t);
  const editions: Record<string, { notes: string[]; meanings: string[] }> = {
    fr: { notes: ['Définition manquante ou à compléter. (Ajouter)', '(Shinjitai)'], meanings: ['volcan'] },
    ms: { notes: ['Bahagian ini memerlukan definisi. Sila tambahkan satu, kemudian sila buang {{defn}}.'], meanings: ['gunung berapi'] },
    pt: { notes: ['Leitura', 'Leitura:'], meanings: ['leitura silenciosa'] },
    ru: { notes: [], meanings: ['вулкан {{семантика|'] },
    th: { notes: ['(deprecated template usage) คำนี้ต้องการคำแปลเป็นภาษาไทย แล้วนำ {{rfdef}} ออก'], meanings: ['ภูเขาไฟ'] },
  };
  const sources: Editions = {};
  for (const [edition, { notes, meanings }] of Object.entries(editions)) {
    languages.add(edition);
    sources[edition] = { dump: 'fixture', files: [edition + '.gz'] };
    const record = { word: '火山', lang_code: 'ja', senses: [...notes, ...meanings].map((gloss) => ({ glosses: [gloss] })) };
    writeFileSync(join(dir, edition + '.gz'), gzipSync(JSON.stringify(record)));
  }
  writeFileSync(pins, JSON.stringify(sources));
  await run();
  for (const [edition, { notes, meanings }] of Object.entries(editions)) {
    const imported = read(edition).split('\n').slice(1, -1).map((row) => row.split('\t')[3]);
    // ToDo: expected: meanings
    assert.deepEqual(imported, [...notes, ...meanings]);
  }
});

function sharedSpelling(t: TestContext) {
  const { dir, pins } = workspace(t);
  const entry = (id: string, reading: string, common: boolean) => ({ id, kanji: [{ text: '市', common }],
    kana: [{ text: reading, common, appliesToKanji: ['*'] }], sense: [] });
  const find = entryFinder([entry('1', 'し', true), entry('2', 'いち', false)], [['word', 'reading']]);
  const record = { word: '市', lang_code: 'ja' };
  const write = (edition: string, value: object) => writeFileSync(join(dir, edition), JSON.stringify({ ...record, ...value }));
  write('pt', { senses: ['mercado', 'cidade', 'feira'].map((gloss) => ({ glosses: [gloss] })) });
  write('ja', { forms: [{ form: 'し' }], translations: [{ lang_code: 'pt', word: 'mercado' }] });
  writeFileSync(pins, JSON.stringify({ ja: { dump: 'fixture', files: ['ja'] }, pt: { dump: 'fixture', files: ['pt'] } }));
  const asked: unknown[] = [];
  const run = async (...rows: string[][]) => {
    await refresh(dir, new Set(['pt']), find, {
      reviewed: reviewedReadings([['wiktionary', 'word', 'meaning', 'reading', 'source'], ...rows], find),
      load: (url) => join(dir, url),
      pages: async (...request) => {
        asked.push(request);
        return { 市: '= {{-ja-}} =\n(いち)\n# mercado\n=== B ===\n# cidade\n# feira' };
      },
    });
    return readFileSync(join(dir, MEANINGS, 'pt.tsv'), 'utf8').split('\n').slice(1, -1);
  };
  return { run, asked };
}

test('a shared spelling takes its readings from the original page', async (t) => {
  const { run, asked } = sharedSpelling(t);
  assert.deepEqual(await run(), ['ja\t市\tし\tmercado', 'pt\t市\t\tcidade', 'pt\t市\t\tfeira', 'pt\t市\tいち\tmercado']);
  assert.deepEqual(asked, [['pt', ['市'], 'fixture']]);
});

test('the reviewed list fills open readings and moves translations of the Japanese edition only', async (t) => {
  const { run } = sharedSpelling(t);
  assert.deepEqual(await run(
    ['pt', '市', 'cidade', 'し', 'AI'], ['pt', '市', 'feira', 'し', 'jmdict'], ['pt', '市', 'feira', 'いち', 'AI'],
    ['pt', '市', 'mercado', 'し', 'AI'], ['ja', '市', 'mercado', 'いち', 'enwiktionary'],
  ), ['ja\t市\tいち\tmercado', 'pt\t市\tいち\tmercado', 'pt\t市\tいち\tfeira', 'pt\t市\tし\tcidade', 'pt\t市\tし\tfeira']);
});

test('a reviewed reading needs a JMdict reading, a known source and no duplicate', async (t) => {
  const { run } = sharedSpelling(t);
  const row = ['pt', '市', 'cidade', 'し', 'AI'];
  await assert.rejects(run(['pt', '市', 'cidade', 'まち', 'AI']), /Review reading まち/);
  await assert.rejects(run(['pt', '市', 'cidade', 'し', 'guess']), /Review reading し/);
  await assert.rejects(run(row, row), /Review reading し/);
});

function updateSetup(t: TestContext) {
  const { dir, pins } = workspace(t);
  const base = 'https://kaikki.org/mswiktionary/';
  const files = ['dictionary.jsonl.gz', 'extra.jsonl'].map((name) => base + name);
  writeFileSync(pins, JSON.stringify({ ms: { dump: '2026-11-01', files } }));
  return { dir, pins, base, files };
}

test('an update downloads every file again and credits the edition dump date', async (t) => {
  const { dir, pins, base, files } = updateSetup(t);
  const cached = (url: string, dump: string) => readFileSync(cachePath(url, join(dir, 'kaikki', dump)));
  const prior = gzipSync('November');
  for (const [dump, archive] of [
    ['2026-11-01', gzipSync('replaced later')], ['2026-11-01', prior], ['2026-12-01', gzipSync('December')],
  ] as const) {
    await updateKaikki(dir, dir, async (url) => {
      if (url === base + 'index.html') return new Response('extracted on 2026-12-14 from the mswiktionary dump dated ' + dump);
      if (url === files[0]) return new Response(archive);
      assert.equal(url, files[1]);
      return new Response('extra');
    });
    assert.deepEqual(readJson(pins), { ms: { dump, files } });
    assert.deepEqual(cached(files[0], dump), archive);
    assert.equal(cached(files[1], dump).toString(), 'extra');
  }
  assert.deepEqual(cached(files[0], '2026-11-01'), prior);
});

test('a slow connection has time to download a large file', async (t) => {
  const { dir, base } = updateSetup(t);
  const timeout = t.mock.method(AbortSignal, 'timeout');
  await updateKaikki(dir, dir, async (url) =>
    new Response(url === base + 'index.html' ? 'mswiktionary dump dated 2026-12-01' : 'updated'));
  assert.deepEqual(timeout.mock.calls.map((call) => call.arguments[0]), [30000, 600000, 600000]);
});

test('a missing supplementary file prevents publishing new dump dates', async (t) => {
  const { dir, pins, base, files } = updateSetup(t);
  const before = readFileSync(pins);
  await assert.rejects(updateKaikki(dir, dir, async (url) => {
    if (url === base + 'index.html') return new Response('mswiktionary dump dated 2026-12-01');
    if (url === files[0]) return new Response('updated');
    return new Response(null, { status: 404 });
  }), /extra.jsonl returned 404/);
  assert.deepEqual(readFileSync(pins), before);
});

test('an update requires one valid, current dump date for the correct edition', async (t) => {
  const { dir, pins, base } = updateSetup(t);
  const before = readFileSync(pins);
  for (const page of [
    'extracted on 2026-12-13', 'frwiktionary dump dated 2026-12-01', 'mswiktionary dump dated 2026-10-01',
    'mswiktionary dump dated 2027-02-30', 'mswiktionary dump dated 2026-12-01 mswiktionary dump dated 2026-12-02',
  ]) {
    await assert.rejects(updateKaikki(dir, dir, async (url) => {
      assert.equal(url, base + 'index.html');
      return new Response(page);
    }), /Review Kaikki dump date/);
  }
  assert.deepEqual(readFileSync(pins), before);
});
