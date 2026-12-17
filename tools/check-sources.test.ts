import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkSources, updateReleases } from './check-sources.ts';
import { JMDICT_SIMPLIFIED, KANJIVG, KANJI_ALIVE, ROOT, sha256, SOURCES } from './sources.ts';

function responses(jmdict: string, kanjivg: string, alive: string): typeof fetch {
  return async (input) => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://api.github.com');
    switch (url.pathname) {
      case '/repos/scriptin/jmdict-simplified/releases/latest': return Response.json({ tag_name: jmdict });
      case '/repos/KanjiVG/kanjivg/releases/latest': return Response.json({ tag_name: kanjivg });
      case '/repos/kanjialive/kanji-data-media/commits/HEAD': return Response.json({ sha: alive });
      default: throw new Error('Unexpected URL ' + url);
    }
  };
}

test('matching release tags and survey commit need no action', async (t) => {
  const request = responses(JMDICT_SIMPLIFIED, 'r' + KANJIVG, KANJI_ALIVE);
  assert.deepEqual(await checkSources(request), []);
  assert.deepEqual(await updateReleases(stage(t).root, request), []);
});

test('all changed sources are reported in one pass', async () => {
  assert.deepEqual(await checkSources(responses('new', 'r' + KANJIVG, 'new')), ['jmdict-simplified', 'Kanji alive']);
  assert.deepEqual(await checkSources(responses(JMDICT_SIMPLIFIED, 'new', KANJI_ALIVE)), ['KanjiVG']);
});

test('an upstream failure or missing tag cannot pass as a current pin', async () => {
  await assert.rejects(checkSources(async () => new Response(null, { status: 403 })), /returned 403/);
  await assert.rejects(checkSources(async () => Response.json({})), /Missing tag_name/);
});

function stage(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'releases-'));
  t.after(() => rmSync(root, { recursive: true }));
  const files = ['tools/sources.ts', 'web/src/main.tsx', 'docs/attribution.md'];
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    copyFileSync(join(ROOT, file), join(root, file));
  }
  return { root, read: () => files.map((file) => readFileSync(join(root, file), 'utf8')) };
}

test('a release update verifies all changed files and updates both credits and the release link', async (t) => {
  const { root, read } = stage(t);
  const version = '4.0.0+20310101000000';
  const date = '20301201';
  const commit = 'a'.repeat(40);
  const archives = ['kanjidic2-all', 'kradfile', 'radkfile', 'jmdict-eng'].map((name) => name + '-' + version + '.json.zip');
  const strokes = 'kanjivg-' + date + '-main.zip';
  const asset = (name: string) => ({ name, digest: 'sha256:' + sha256(name) });
  const request: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('api.github.com/repos/scriptin')) return Response.json({ tag_name: version, assets: archives.map(asset) });
    if (url.includes('api.github.com/repos/KanjiVG')) return Response.json({ tag_name: 'r' + date, assets: [asset(strokes)] });
    if (url.includes('api.github.com/repos/kanjialive')) return Response.json({ sha: commit });
    if (url === SOURCES.kanjialive.url.replace(KANJI_ALIVE, commit)) return new Response('updated CSV');
    const filename = url.split('/').at(-1)!;
    assert(url.endsWith('/download/' + (filename === strokes ? 'r' + date : version) + '/' + filename));
    return new Response(filename);
  };
  assert.deepEqual(await updateReleases(root, request), ['jmdict-simplified', 'KanjiVG', 'Kanji alive']);
  const [pins, page, credits] = read();
  for (const text of [pins, page, credits]) {
    assert(text.includes(version));
    assert(text.includes(date));
  }
  assert(credits.includes('/tag/' + encodeURIComponent(version)));
  for (const input of [...archives, strokes, 'updated CSV']) assert(pins.includes(sha256(input)));
  for (const value of [commit, SOURCES.jlpt.sha256, SOURCES['word-frequency'].sha256]) assert(pins.includes(value));
});

test('invalid tags, missing assets and failed verification leave the release records intact', async (t) => {
  const { root, read } = stage(t);
  const before = read();
  const vg = 'r' + KANJIVG;
  await assert.rejects(updateReleases(root, responses("bad'tag", vg, KANJI_ALIVE)), /Unexpected version/);
  await assert.rejects(updateReleases(root, responses(JMDICT_SIMPLIFIED, vg, 'short')), /Unexpected version/);
  const request = responses(JMDICT_SIMPLIFIED, 'r20301201', KANJI_ALIVE);
  await assert.rejects(updateReleases(root, request), /Missing SHA-256/);
  await assert.rejects(updateReleases(root, async (input) => {
    if (String(input).includes('api.github.com/repos/KanjiVG'))
      return Response.json({ tag_name: 'r20301201', assets: [{ name: 'kanjivg-20301201-main.zip', digest: 'sha256:' + sha256('valid') }] });
    if (String(input).endsWith('.zip')) return new Response('corrupt');
    return request(input);
  }), /Checksum mismatch/);
  assert.deepEqual(read(), before);
});
