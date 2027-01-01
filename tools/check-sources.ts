import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { download, isMain, JMDICT_SIMPLIFIED, KANJIVG, KANJI_ALIVE, SOURCES } from './sources.ts';

// Check the same release channels used for the build and the coverage survey.
const sources = [
  {
    name: 'jmdict-simplified', pin: JMDICT_SIMPLIFIED, endpoint: 'scriptin/jmdict-simplified/releases/latest',
    field: 'tag_name', format: /^\d+\.\d+\.\d+\+\d{14}$/, files: ['kanjidic2', 'jmdict', 'kradfile', 'radkfile'],
  },
  {
    name: 'KanjiVG', pin: 'r' + KANJIVG, endpoint: 'KanjiVG/kanjivg/releases/latest',
    field: 'tag_name', format: /^r\d{8}$/, files: ['kanjivg'],
  },
  {
    name: 'Kanji alive', pin: KANJI_ALIVE, endpoint: 'kanjialive/kanji-data-media/commits/HEAD',
    field: 'sha', format: /^[a-f0-9]{40}$/, files: ['kanjialive'],
  },
] as const;

type Release = { sha?: string; tag_name?: string };

async function changedSources(request: typeof fetch) {
  const changes = [];
  for (const source of sources) {
    const { name, pin, endpoint, field } = source;
    const url = 'https://api.github.com/repos/' + endpoint;
    const response = await request(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(url + ' returned ' + response.status);
    const data = await response.json() as Release;
    const current = data[field];
    if (typeof current !== 'string' || !current.trim()) throw new Error('Missing ' + field + ' at ' + url);
    console.log(name, 'pinned', pin, 'upstream', current);
    if (pin !== current) changes.push({ ...source, current });
  }
  return changes;
}

export async function checkSources(request = fetch) {
  return (await changedSources(request)).map(({ name }) => name);
}

function replacePin(text: string, pin: string, value: string) {
  if (!text.includes(pin)) throw new Error('Missing pin ' + pin);
  return text.replace(pin, value);
}

export async function updateReleases(root: string, request = fetch) {
  const changes = await changedSources(request);
  if (!changes.length) return [];
  const cache = join(root, '.cache/sources');
  const sourceFile = join(root, 'tools/sources.ts');
  const pageFile = join(root, 'web/src/main.tsx');
  const creditFile = join(root, 'docs/attribution.md');
  let pins = readFileSync(sourceFile, 'utf8');
  let page = readFileSync(pageFile, 'utf8');
  let credits = readFileSync(creditFile, 'utf8');

  for (const { name, pin, current, field, format, files } of changes) {
    if (!format.test(current)) throw new Error('Unexpected version for ' + name + ': ' + current);
    // KanjiVG prefixes its tag with r, but uses the bare date in the filename.
    const before = name === 'KanjiVG' ? pin.slice(1) : pin;
    const after = name === 'KanjiVG' ? current.slice(1) : current;
    pins = replacePin(pins, "'" + before + "'", "'" + after + "'");
    if (field === 'tag_name') {
      page = replacePin(page, pin, current);
      credits = replacePin(credits, pin, current);
      if (name === 'jmdict-simplified')
        credits = replacePin(credits, encodeURIComponent(pin), encodeURIComponent(current));
    }
    for (const file of files) await download(SOURCES[file].replaceAll(before, after), { cache, request });
  }

  writeFileSync(sourceFile, pins);
  writeFileSync(pageFile, page);
  writeFileSync(creditFile, credits);
  return changes.map(({ name }) => name);
}

if (isMain(import.meta.url)) {
  const changes = await checkSources();
  if (changes.length) {
    console.error('Review changed sources:', changes.join(', '));
    console.error('Run npm run update:dictionaries and follow “Moving a pinned source” in .agents/build.md.');
    process.exitCode = 1;
  }
}
