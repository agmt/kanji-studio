import test from 'node:test';
import assert from 'node:assert/strict';
import { latestRevisions, query, tableRows, frenchInfoboxes } from './import-wikipedia.ts';

test('normalized titles and redirects retain the extraction fields', async () => {
  const source = { title: 'old_title', revision: 12, character: 'Kanji', meaning: 'Gloss' };
  const request = async () => ({ query: {
    normalized: [{ from: 'old_title', to: 'Old title' }], redirects: [{ from: 'Old title', to: 'New title' }],
    pages: [{ title: 'New title', revisions: [{ revid: 34 }] }],
  } });
  assert.deepEqual(await latestRevisions('en', [source], request), [{ ...source, revision: 34 }]);
  assert.equal(source.revision, 12);
});

test('a missing Wikipedia page stops the refresh', async () => {
  const request = async () => ({ query: { pages: [{ title: 'Gone', missing: true }] } });
  await assert.rejects(latestRevisions('en', [{ title: 'Gone', revision: 12, character: 'Kanji', meaning: 'Gloss' }], request), /Gone/);
});

test('rate limits delay the next query as requested', async (t) => {
  const replies = [new Response(null, { status: 429, headers: { 'Retry-After': '12' } }), Response.json({ ok: true })];
  const wait = t.mock.fn(async (_ms: number) => {});
  assert.deepEqual(await query('en', { action: 'query' }, 'wikipedia', async () => replies.shift()!, wait), { ok: true });
  assert.equal(wait.mock.callCount(), 1);
  assert.deepEqual(wait.mock.calls[0].arguments, [12000]);
});

test('table imports identify variant forms and discard hidden content', () => {
  const source = { character: 'Kanji', meaning: 'Meaning|Gloss' };
  const html = '<table><tr><th>Kanji</th><th>Old</th><th>Gloss</th></tr>' +
    '<tr><td>頬</td><td>頰</td><td>cheek<sup class="reference">note</sup></td></tr>' +
    '<tr><td colspan="3">Notes</td></tr></table>';
  assert.deepEqual([...tableRows('en', source, html)], [['頰', 'cheek']]);
  assert.throws(() => [...tableRows('en', source, html.replace('頰', '山'))], /variant/);
});

test('French infoboxes must match the pinned character and revision', async () => {
  const request = async () => ({ query: { pages: [{ revisions: [{ revid: 1,
    slots: { main: { content: '|AperçuKanji = 山\n|traduction = [[mont|montagne]]' } },
  }] }] } });
  const read = (kanji: string) => Array.fromAsync(frenchInfoboxes([{ title: 'Montagne', kanji, revision: 1 }], request));
  assert.deepEqual(await read('山'), [['山', 'montagne']]);
  await assert.rejects(read('水'), /infobox/);
});
