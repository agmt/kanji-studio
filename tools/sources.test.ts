import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JMDICT_SIMPLIFIED, KANJIVG, ROOT, cachePath, download, readSource } from './sources.ts';

test('Data sources and distributed credits name the pinned releases', () => {
  const page = readFileSync(join(ROOT, 'web/src/main.tsx'), 'utf8').replace(/\s+/g, ' ');
  const credits = readFileSync(join(ROOT, 'docs/attribution.md'), 'utf8');
  assert(page.includes('jmdict-simplified release ' + JMDICT_SIMPLIFIED + '.'));
  assert(page.includes('KanjiVG release r' + KANJIVG + ' by'));
  assert(credits.includes('jmdict-simplified release `' + JMDICT_SIMPLIFIED + '`.'));
  assert(credits.includes('release `r' + KANJIVG + '`.'));
});

// The revision changes in the path but the downloaded file keeps the same name.
const revision = (name: string) => `https://example.org/${name}/levels.json`;
for (const [label, cached, calls] of [
  ['reuse a cached download', 'new', 0],
  ['store a missing download', null, 1],
  ['download a new revision instead of reusing the old file', 'old', 1],
] as const) {
  test(label, async (t) => {
    const cache = mkdtempSync(join(tmpdir(), 'downloads-'));
    t.after(() => rmSync(cache, { recursive: true }));
    if (cached) await download(revision(cached), { cache, request: async () => new Response(cached) });
    const request = t.mock.fn(async () => new Response('new'));
    assert.equal((await readSource('jlpt', { cache, request, url: revision('new') })).toString(), 'new');
    assert.equal(request.mock.callCount(), calls);
    if (calls) assert.equal((request.mock.calls[0].arguments as unknown[])[0], revision('new'));
    if (cached) assert.equal(readFileSync(cachePath(revision(cached), cache), 'utf8'), cached);
  });
}

test('a failed or interrupted download keeps the cached file and leaves no partial file', async (t) => {
  const cache = mkdtempSync(join(tmpdir(), 'downloads-'));
  t.after(() => rmSync(cache, { recursive: true }));
  const files = () => readdirSync(cache, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => f.name);
  const interrupted = () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode('par')); },
    pull(controller) { controller.error(new Error('connection lost')); },
  }));
  for (const [respond, message] of [
    [() => new Response(null, { status: 404 }), /returned 404/], [interrupted, /connection lost/],
  ] as const) {
    await assert.rejects(readSource('jlpt', { cache, url: revision('new'), request: async () => respond() }), message);
    assert.deepEqual(files(), []);
  }
  await download(revision('new'), { cache, request: async () => new Response('new') });
  await assert.rejects(download(revision('new'), { cache, request: async () => interrupted() }), /connection lost/);
  assert.deepEqual(files(), ['levels.json']);
  assert.equal(readFileSync(cachePath(revision('new'), cache), 'utf8'), 'new');
});
