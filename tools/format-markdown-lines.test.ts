import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { reformat } from './format-markdown-lines.ts';

test('the Markdown check in a source archive covers shipped documents and ignores dependencies', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'kanji-docs-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['tools', 'docs/decisions', '.agents', 'node_modules']) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  const script = join(root, 'tools/format-markdown-lines.ts');
  copyFileSync(join(import.meta.dirname, 'format-markdown-lines.ts'), script);
  writeFileSync(join(root, 'package.json'), '{"type":"module"}');
  const check = () => spawnSync(process.execPath, ['--import', import.meta.resolve('tsx'), script, '--check'], {
    cwd: root, encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: root, LC_ALL: 'C' },
  });
  writeFileSync(join(root, 'node_modules/README.md'), 'Leave. Alone.\n');
  const paths = ['README.md', 'docs/decisions/study.md', '.agents/build.md'].map((p) => join(root, p));
  for (const path of paths) writeFileSync(path, 'One.\nTwo.\n');
  const clean = check();
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(clean.stdout, '');
  for (const path of paths) writeFileSync(path, 'One. Two.\n');
  const invalid = check();
  assert.equal(invalid.status, 1);
  assert.deepEqual(invalid.stdout.trim().split(/\r?\n/).sort(), paths.sort());
});

test('a line ends after each sentence and clause mark', () => {
  assert.equal(reformat("One. Two? Three! Four; five: six, seven.\n"), "One.\nTwo?\nThree!\nFour;\nfive:\nsix, seven.\n");
});

test('a wrapped paragraph is joined first', () => {
  assert.equal(reformat("The pad is 9 cm wide and the\nstroke is 2.9 cm. The guide starts\nat the dot.\n"), "The pad is 9 cm wide and the stroke is 2.9 cm.\nThe guide starts at the dot.\n");
});

test('commas and lengths never break', () => {
  const long = "a, ".repeat(100) + "end.";
  assert.equal(reformat(long + "\n"), long + "\n");
});

test('decimals abbreviations and initials end nothing', () => {
  const text = "At 2.9 cm, e.g. the strokes, i.e. both, as Lee et al. (2025) and J. N. Li show in Fig. 3 and Eq. 4, on p. 12 vs. the toolkit.\n";
  assert.equal(reformat(text), text);
});

test('a dot before a lowercase word is no sentence end', () => {
  assert.equal(reformat("Read plan.md. then the rest.\n"), "Read plan.md. then the rest.\n");
});

test('closing brackets quotes and emphasis stay with their mark', () => {
  assert.equal(reformat("It starts (as shown.) Then *it curves.* Then \"it ends.\" End.\n"), "It starts (as shown.)\nThen *it curves.*\nThen \"it ends.\"\nEnd.\n");
});

test('a quote closed just before the mark', () => {
  assert.equal(reformat("Press \"Restore all defaults\". The default matches the learners'. The scores add up.\n"), "Press \"Restore all defaults\".\nThe default matches the learners'.\nThe scores add up.\n");
});

test('nothing breaks inside a formula a code span a link or a tag', () => {
  const text = "See $x: y. Z$ and `a. B; c` and [plan.md, \"Writing. The pad\"](plan.md#2-the-pad) and <span title=\"a: b. C\">x</span> here.\n";
  assert.equal(reformat(text), text);
});

test('a double backtick span holds a single backtick', () => {
  const text = "Use ``a ` b. C`` here.\n";
  assert.equal(reformat(text), text);
});

test('no line starts as a list a heading a quote or a table row', () => {
  const text = "Take one; - two. # Three. > Four. | Five. 1. Six. 2) seven.\n";
  assert.equal(reformat(text), "Take one; - two. # Three. > Four. | Five. 1.\nSix. 2) seven.\n");
});

test('a table four spaces under an item or without outer pipes', () => {
  const nested = "- An item.\n\n    | A. B | C: D |\n    |---|---|\n    | e. F | g; H |\n";
  const bare = "A. B | C: D\n---|---\ne. F | g; H\n";
  assert.equal(reformat(nested), nested);
  assert.equal(reformat(bare), bare);
});

test('tables headings code and display maths are left alone', () => {
  const text = "# A heading. Two sentences.\n\n| A. B | C; D |\n|---|---|\n\n```\nx. Y; z\n```\n\n$$\na. B\n$$\n\n    indented. Code; here\n";
  assert.equal(reformat(text), text);
});

test('front matter html and link definitions are left alone', () => {
  const text = "---\nname: x. Y\n---\n\n<div>\nA. B\n</div>\n\n[id]: http://x.y/a. B\n";
  assert.equal(reformat(text), text);
});

test('a reference list keeps one entry a line', () => {
  const text = "## 5. References\n\n1. Sample, J. N. (2025). *Stroke order*. Study notes.\n";
  assert.equal(reformat(text), text);
});

test('a list item keeps its marker and its indentation', () => {
  assert.equal(reformat("- First. Second;\n  third.\n  - Nested. Item.\n10. Ten. Eleven.\n"), "- First.\n  Second;\n  third.\n  - Nested.\n    Item.\n10. Ten.\n    Eleven.\n");
});

test('a number inside a paragraph starts no list', () => {
  assert.equal(reformat("It was measured in\n2026. It holds.\n"), "It was measured in 2026.\nIt holds.\n");
});

test('a marker left of an item paragraph is the next item whatever its number', () => {
  const text = "2. Two.\n\n   More of two. Still two.\n3. Three. Done.\n";
  assert.equal(reformat(text), "2. Two.\n\n   More of two.\n   Still two.\n3. Three.\n   Done.\n");
});

test('a hard break is kept', () => {
  assert.equal(reformat("One line  \nnext. Two.\nThree\\\nfour.\n"), "One line  \nnext.\nTwo.\nThree\\\nfour.\n");
});

test('a setext heading and a rule are left alone', () => {
  const text = "A title. Two.\n=====\n\nText. More.\n\n---\n";
  assert.equal(reformat(text), "A title. Two.\n=====\n\nText.\nMore.\n\n---\n");
});

test('a second run changes nothing', () => {
  const text = "Some text, with a list:\n\n- One. Two; three:\n  four.\n\nA paragraph that ends here. And another\nthat goes on; after a colon: here.\n";
  const once = reformat(text);
  assert.equal(reformat(once), once);
});
