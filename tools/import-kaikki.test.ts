import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { refresh, updateKaikki } from './import-kaikki.ts';
import { type Editions, readJson, sha256 } from './sources.ts';

function workspace(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'kaikki-'));
  t.after(() => rmSync(dir, { recursive: true }));
  return { dir, pins: join(dir, 'kaikki_sources.json') };
}

function setup(t: TestContext) {
  const { dir, pins } = workspace(t);
  const table = join(dir, 'kaikki_word_meanings.tsv');
  const languages = new Set(['fr', 'ru']);
  const spellings = new Set(['火山']);
  const sources: Editions = {};
  for (const [edition, gloss] of [['fr', 'volcan'], ['ru', 'вулкан']]) {
    const url = edition + '.gz';
    const record = { word: '火山', lang_code: 'ja', senses: [{ glosses: [gloss] }] };
    writeFileSync(join(dir, url), gzipSync(JSON.stringify(record)));
    sources[edition] = { dump: 'fixture', files: [{ sha256: edition, url }] };
  }
  writeFileSync(pins, JSON.stringify(sources));
  async function run() {
    const files: string[] = [];
    await refresh(dir, languages, spellings, ({ url }) => {
      files.push(url);
      return join(dir, url);
    });
    return files;
  }
  return { dir, pins, table, run, spellings, languages };
}

test('every import reads all editions and leaves the source pins untouched', async (t) => {
  const { pins, table, run } = setup(t);
  const original = readFileSync(pins);
  assert.deepEqual(await run(), ['fr.gz', 'ru.gz']);
  const reviewed = readFileSync(table);
  assert.deepEqual(await run(), ['fr.gz', 'ru.gz']);
  assert.deepEqual(readFileSync(pins), original);
  assert.deepEqual(readFileSync(table), reviewed);
});

test('a changed source replaces its previous meanings and preserves other editions', async (t) => {
  const { dir, pins, table, run } = setup(t);
  await run();
  const sources = readJson<Editions>(pins);
  sources.fr.files = [{ url: 'updated.gz', sha256: 'updated' }];
  writeFileSync(pins, JSON.stringify(sources));
  const record = { word: '火山', lang_code: 'ja', senses: [{ glosses: ['volcan actif'] }] };
  writeFileSync(join(dir, 'updated.gz'), gzipSync(JSON.stringify(record)));
  assert.deepEqual(await run(), ['updated.gz', 'ru.gz']);
  const rows = readFileSync(table, 'utf8');
  assert.match(rows, /fr\t火山\tfr\tvolcan actif\n/);
  assert.doesNotMatch(rows, /fr\t火山\tfr\tvolcan\n/);
  assert.match(rows, /ru\t火山\tru\tвулкан\n/);
});

test('refresh restores missing rows and applies the current language selection', async (t) => {
  const { table, run, languages } = setup(t);
  await run();
  const before = readFileSync(table, 'utf8');
  const withoutFrench = before.replace('fr\t火山\tfr\tvolcan\n', '');
  assert.notEqual(withoutFrench, before);
  writeFileSync(table, withoutFrench);
  await run();
  assert.equal(readFileSync(table, 'utf8'), before);
  languages.delete('fr');
  await run();
  assert.equal(readFileSync(table, 'utf8'), withoutFrench);
});

test('a supplementary headword is read with its edition', async (t) => {
  const { dir, pins, table, run, spellings } = setup(t);
  await run();
  const sources = readJson<Editions>(pins);
  sources.fr.files.push({ url: 'extra', sha256: 'headword' });
  writeFileSync(pins, JSON.stringify(sources));
  writeFileSync(join(dir, 'extra'), JSON.stringify({ word: '山', lang_code: 'ja', senses: [{ glosses: ['montagne'] }] }));
  spellings.add('山');
  assert.deepEqual(await run(), ['fr.gz', 'extra', 'ru.gz']);
  assert.match(readFileSync(table, 'utf8'), /fr\t山\tfr\tmontagne/);
});

test('a failed download leaves both reviewed files intact', async (t) => {
  const { dir, pins, table, run } = setup(t);
  await run();
  const snapshot = () => [readFileSync(table), readFileSync(pins)];
  const before = snapshot();
  rmSync(join(dir, 'ru.gz'));
  await assert.rejects(run(), { code: 'ENOENT' });
  assert.deepEqual(snapshot(), before);
});

test('an archive without Japanese entries cannot erase reviewed meanings', async (t) => {
  const { dir, table, run } = setup(t);
  await run();
  const before = readFileSync(table);
  writeFileSync(join(dir, 'ru.gz'), gzipSync('{"word":"volcano","lang_code":"en"}'));
  await assert.rejects(run(), /No Japanese entries in ru.gz/);
  assert.deepEqual(readFileSync(table), before);
});

function updateSetup(t: TestContext) {
  const { dir, pins } = workspace(t);
  const base = 'https://kaikki.org/mswiktionary/';
  const files = ['dictionary.jsonl.gz', 'extra.jsonl'].map((name) => ({ url: base + name, sha256: sha256('old') }));
  writeFileSync(pins, JSON.stringify({ ms: { dump: '2026-11-01', files } }));
  return { dir, pins, base, files };
}

test('an update downloads every file again and credits the edition dump date', async (t) => {
  const { dir, pins, base, files } = updateSetup(t);
  const cache = join(dir, 'kaikki');
  mkdirSync(cache);
  const prior = join(cache, files[0].sha256);
  writeFileSync(prior, 'old');
  for (const dump of ['2026-11-01', '2026-12-01']) {
    const archive = gzipSync('new ' + dump);
    await updateKaikki(dir, dir, async (url) => {
      if (url === base + 'index.html') return new Response('extracted on 2026-12-14 from the mswiktionary dump dated ' + dump);
      if (url === files[0].url) return new Response(archive);
      assert.equal(url, files[1].url);
      return new Response('extra');
    });
    const expected = files.map(({ url }, i) => ({ url, sha256: sha256(i ? 'extra' : archive) }));
    assert.deepEqual(readJson(pins), { ms: { dump, files: expected } });
    assert.deepEqual(readFileSync(join(cache, expected[0].sha256)), archive);
    assert.equal(readFileSync(join(cache, expected[1].sha256), 'utf8'), 'extra');
  }
  assert.equal(readFileSync(prior, 'utf8'), 'old');
});

test('a missing supplementary file prevents publishing new dates and checksums', async (t) => {
  const { dir, pins, base, files } = updateSetup(t);
  const before = readFileSync(pins);
  await assert.rejects(updateKaikki(dir, dir, async (url) => {
    if (url === base + 'index.html') return new Response('mswiktionary dump dated 2026-12-01');
    if (url === files[0].url) return new Response('updated');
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
