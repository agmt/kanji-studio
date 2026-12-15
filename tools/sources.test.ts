import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JMDICT_SIMPLIFIED, KANJIVG, ROOT, SOURCES, checked, sha256 } from './sources.ts';

test('Data sources and distributed credits name the pinned releases', () => {
  const page = readFileSync(join(ROOT, 'web/src/main.tsx'), 'utf8').replace(/\s+/g, ' ');
  const credits = readFileSync(join(ROOT, 'docs/attribution.md'), 'utf8');
  assert(page.includes('jmdict-simplified release ' + JMDICT_SIMPLIFIED + '.'));
  assert(page.includes('KanjiVG release r' + KANJIVG + ' by'));
  assert(credits.includes('jmdict-simplified release `' + JMDICT_SIMPLIFIED + '`.'));
  assert(credits.includes('release `r' + KANJIVG + '`.'));
});

// The revision changes in the path but the downloaded file keeps the same name.
for (const [label, cached, served, calls, valid] of [
  ['reuse a verified download', 'current', 'old', 0, true],
  ['store a missing download', null, 'current', 1, true],
  ['reject a mismatched download', null, 'wrong', 1, false],
  ['refresh a stale cached download', 'old', 'current', 1, true],
  ['keep the prior cache when a refresh fails', 'old', 'wrong', 1, false],
] as const) {
  test(label, async (t) => {
    const cache = mkdtempSync(join(tmpdir(), 'downloads-'));
    t.after(() => rmSync(cache, { recursive: true }));
    const source = { url: SOURCES.jlpt.url, sha256: sha256('current') };
    const file = join(cache, 'jlpt', 'kanji-jouyou.json');
    mkdirSync(join(cache, 'jlpt'));
    if (cached) writeFileSync(file, cached);
    const request = t.mock.fn(async () => new Response(served));
    const result = checked('jlpt', { cache, request, source });
    if (valid) assert.equal((await result).toString(), 'current');
    else await assert.rejects(result, /Checksum mismatch for jlpt/);
    assert.equal(request.mock.callCount(), calls);
    if (calls) assert.deepEqual(request.mock.calls[0].arguments, [source.url]);
    assert.equal(existsSync(file) ? readFileSync(file, 'utf8') : null, valid ? 'current' : cached);
  });
}
