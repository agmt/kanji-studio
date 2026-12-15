import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { updateReleases } from './check-sources.ts';
import { updateKaikki } from './import-kaikki.ts';
import { type Editions, ROOT, isMain, readJson, readTable } from './sources.ts';

const outputs = [
  'tools/sources.ts', 'docs/attribution.md', 'web/src/main.tsx',
  'content/wikipedia/kanji_list_instructions.json', 'content/wikipedia/kanji_meanings.tsv',
  'content/wiktionary/kaikki_sources.json', 'content/wiktionary/kaikki_word_meanings.tsv',
];

function runTool(cwd: string, tool: string, ...args: string[]) {
  console.log('Running', tool, ...args);
  execFileSync(process.execPath, ['--import', 'tsx', 'tools/' + tool, ...args], { cwd, stdio: 'inherit' });
}

export async function updateDictionaries(root = ROOT, { releases = updateReleases, kaikki = updateKaikki, run = runTool } = {}) {
  const cache = join(root, '.cache/sources');
  mkdirSync(cache, { recursive: true });
  const stage = mkdtempSync(join(root, '.cache/update-'));
  try {
    // Run each tool in a fresh process so it reads the new release pins.
    const original = new Map(outputs.map((file) => [file, readFileSync(join(root, file))]));
    for (const path of ['tools', 'content', 'package-lock.json', 'docs/attribution.md', 'web/src/main.tsx'])
      cpSync(join(root, path), join(stage, path), { recursive: true });
    mkdirSync(join(stage, '.cache'));
    symlinkSync(cache, join(stage, '.cache/sources'), 'junction');

    await releases(stage);
    run(stage, 'import-wikipedia.ts', '--latest');
    const directory = join(stage, 'content/wiktionary');
    await kaikki(directory, cache);
    run(stage, 'import-kaikki.ts');
    const editions = readJson<Editions>(join(directory, 'kaikki_sources.json'));
    const found = new Set(readTable(join(directory, 'kaikki_word_meanings.tsv')).map(([edition]) => edition));
    for (const edition of Object.keys(editions))
      if (!found.has(edition)) throw new Error('No Wiktionary meanings for ' + edition);
    run(stage, 'build-data.ts');

    // A refresh can take minutes. Keep edits made while the downloads ran.
    const changed = outputs.filter((file) => !original.get(file)!.equals(readFileSync(join(stage, file))));
    for (const [file, before] of original)
      if (!before.equals(readFileSync(join(root, file)))) throw new Error('File changed during update: ' + file);
    const replaced: string[] = [];
    try {
      for (const file of changed) {
        renameSync(join(stage, file), join(root, file));
        replaced.push(file);
      }
    } catch (error) {
      for (const file of replaced) writeFileSync(join(root, file), original.get(file)!);
      throw error;
    }
    return changed;
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

if (isMain(import.meta.url)) {
  const changed = await updateDictionaries();
  console.log(changed.length ? 'Review the dictionary changes with git diff.' : 'Dictionaries are up to date.');
}
