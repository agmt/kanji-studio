import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { rm, readFile, writeFile } from 'node:fs/promises';
// A previous build may have left a standalone checker in Vite’s public directory.
await rm('build/strokes.wasm', { force: true });

// npm lists the root first, then installed packages including nested dependencies.
const packages = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { encoding: 'utf8' })
  .trimEnd().split(/\r?\n/).slice(1).sort();
const notices = await Promise.all(
  packages.map(async (directory) => {
    const { name, version } = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'));
    const licence = await readFile(join(directory, 'LICENSE'), 'utf8');
    if (!licence.trim()) throw new Error('Empty licence for ' + name);
    return name + '@' + version + '\n\n' + licence;
  })
);
notices.push(await readFile('web/assets/tenshotai/shuowen-seal-notices.txt', 'utf8'));
await writeFile('build/THIRD_PARTY_NOTICES.txt', notices.join('\n\n'));
