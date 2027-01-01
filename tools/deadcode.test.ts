import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ROOT } from './sources.ts';

test('the unused code report checks a project before the first dictionary build', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'kanji-knip-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const path of ['package.json', 'knip.jsonc', 'vite.config.ts', 'web/assets']) {
    cpSync(join(ROOT, path), join(root, path), { recursive: true });
  }
  symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'junction');
  writeFileSync(join(root, 'index.html'), '<script type="module" src="/main.ts"></script>');
  writeFileSync(join(root, 'main.ts'), 'export {};');
  writeFileSync(join(root, 'unused.ts'), 'export {};');

  const result = spawnSync('npm', ['run', 'deadcode'], {
    cwd: root, encoding: 'utf8', shell: process.platform === 'win32',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stderr, /study-data\.stamp/);
  assert.match(result.stdout, /unused\.ts/);
  assert.doesNotMatch(result.stdout, /main\.ts|vite\.config\.ts/);
});
