import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { updateDictionaries } from './update-dictionaries.ts';

const pins = 'tools/sources.ts';
const revisions = 'content/wikipedia/kanji_list_instructions.json';
const kanji = 'content/wikipedia/kanji_meanings.tsv';
const manifest = 'content/wiktionary/kaikki_sources.json';
const words = 'content/wiktionary/kaikki_word_meanings/fr.tsv';
const corrections = 'content/wiktionary/word_meaning_corrections.json';
const read = (dir: string, file: string) => readFileSync(join(dir, file), 'utf8');

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'dictionaries-'));
  t.after(() => rmSync(root, { recursive: true }));
  const files = [pins, revisions, kanji, manifest, words, corrections, 'docs/attribution.md', 'web/src/main.tsx', 'package-lock.json'];
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), 'original');
  }
  const steps = {
    async releases(stage: string) {
      writeFileSync(join(stage, pins), 'new release');
      return ['jmdict-simplified' as const];
    },
    async kaikki(directory: string) {
      writeFileSync(join(directory, 'kaikki_sources.json'), '{"fr": {}}');
    },
    run(stage: string, tool: string, ...args: string[]) {
      assert.equal(read(stage, pins), 'new release');
      if (tool === 'import-wikipedia.ts') {
        assert.deepEqual(args, ['--latest']);
        writeFileSync(join(stage, revisions), 'new revisions');
        writeFileSync(join(stage, kanji), 'new kanji');
      } else if (tool === 'import-kaikki.ts') {
        assert.equal(read(stage, kanji), 'new kanji');
        assert.equal(read(stage, manifest), '{"fr": {}}');
        writeFileSync(join(stage, words), 'fr\t火山\tかざん\tvolcan\n');
      } else {
        assert.equal(tool, 'build-data.ts');
        assert.match(read(stage, words), /volcan/);
        assert.equal(read(stage, corrections), 'original');
      }
    },
  };
  return { root, steps, files };
}

test('one update imports all tables with the new pins and leaves corrections alone', async (t) => {
  const { root, steps } = fixture(t);
  const changed = await updateDictionaries(root, steps);
  assert.deepEqual(changed, [pins, revisions, kanji, manifest, words]);
  assert.match(read(root, words), /volcan/);
  assert.equal(read(root, corrections), 'original');
  assert.deepEqual(await updateDictionaries(root, steps), []);
  assert.deepEqual(readdirSync(join(root, '.cache')), ['sources']);
});

test('a failed download, missing edition or rejected build leaves the reviewed files intact', async (t) => {
  const { root, steps, files } = fixture(t);
  await assert.rejects(updateDictionaries(root, { ...steps, kaikki: async () => { throw new Error('offline'); } }), /offline/);
  await assert.rejects(updateDictionaries(root, { ...steps, run() {} }), /No Wiktionary meanings for fr/);
  await assert.rejects(updateDictionaries(root, { ...steps, run(stage, tool, ...args) {
    steps.run(stage, tool, ...args);
    if (tool === 'build-data.ts') throw new Error('stale correction');
  } }), /stale correction/);
  for (const file of files) assert.equal(read(root, file), 'original');
  assert.deepEqual(readdirSync(join(root, '.cache')), ['sources']);
});

test('an edit made during an update survives and stops the other replacements', async (t) => {
  const { root, steps } = fixture(t);
  await assert.rejects(updateDictionaries(root, { ...steps, async kaikki(directory) {
    await steps.kaikki(directory);
    writeFileSync(join(root, words), 'manual edit');
  } }), /File changed during update/);
  assert.equal(read(root, words), 'manual edit');
  assert.equal(read(root, pins), 'original');
});
