// Keep a clause per line without changing Markdown block structure.
import { execFileSync } from 'node:child_process';
import { existsSync, globSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const FENCE = /^\s*(`{3,}|~{3,})/;
const DISPLAY_MATH = /^\s*\$\$\s*$/;
const HEADING = /^\s{0,3}#{1,6}(\s|$)/;
const REFERENCES = /^\s{0,3}#{1,6}\s+(\d+(\.\d+)*\.?\s+)?(References|Bibliography)\s*$/;
const ITEM = /^(\s*)([-+*]|\d{1,9}[.)])(\s+)\S/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const SETEXT = /^\s{0,3}(=+|-+)\s*$/;
const VERBATIM_START = /^\s{0,3}(\||<[A-Za-z!\/?]|\[[^\]]+\]:)/;
const TABLE_DELIMITER = /^(?=[^-]*-)[\s|:-]*\|[\s|:-]*$/;
const HARD_BREAK = /(  +|\\)$/;
const MARK = /([.?!;:])([)\]\"'”’*_]*)(\s+)(?=\S)/g;
const BLOCK_START = /^([-+*](\s|$)|#{1,6}(\s|$)|>|\||\d{1,9}[.)](\s|$)|=+\s*$|-+\s*$|`{3}|~{3}|\$\$|<[A-Za-z!\/?]|\[[^\]]+\]:)/;
const SENTENCE_START = /^[A-Z0-9$\[(`*_\"'“‘#\\]/;
const ABBREVIATIONS = new Set(('al approx cf ch dr e.g ed eds eq eqs etc fig figs i.e inc jr ltd mr mrs ms no nos p pp prof resp sec sr st vol vols vs').split(' '));

// Mask code before math, links and HTML so punctuation in one cannot start another.
// Keep UTF-16 offsets aligned with the original text for matchAll.
function protectedText(text: string) {
  const mask = (s: string) => ' '.repeat(s.length);
  return text
    .replace(/(?<!`)(`+)(?!`)[\s\S]*?\1(?!`)/g, mask)
    .replace(/(?<![\\$])\$(?!\$)[^$]+?(?<!\\)\$(?!\$)/g, mask)
    .replace(/!?\[(?:[^\[\]]|\[[^\[\]]*\])*\](?:\([^()\s]*(?:\([^()]*\)[^()\s]*)*(?:\s+"[^"]*")?\)|\[[^\]]*\])/g, mask)
    .replace(/<[A-Za-z\/!?][^>]*>/g, mask);
}

function linesOf(text: string) {
  const masked = protectedText(text);
  const out = [];
  let start = 0;
  for (const match of text.matchAll(MARK)) {
    const at = match.index;
    const next = at + match[0].length;
    const rest = text.slice(next);
    if (masked[at] === ' ' || BLOCK_START.test(rest)) continue;
    if ('.?!'.includes(text[at]) && !SENTENCE_START.test(rest)) continue;
    if (text[at] === '.') {
      const word = text.slice(0, at).match(/[^\s(\["'“‘]*["']?$/)![0];
      if (!word || /^[A-Z]$/.test(word) || ABBREVIATIONS.has(word.toLowerCase())) continue;
    }
    out.push(text.slice(start, next - match[3].length));
    start = next;
  }
  out.push(text.slice(start));
  return out;
}

type Unit = { first: string; rest: string; lines: string[] };

function rewrap({ first, rest, lines }: Unit) {
  const out = [], segment = [];
  for (const [i, line] of lines.entries()) {
    const last = i === lines.length - 1;
    const hard = last ? '' : line.match(HARD_BREAK)?.[0] ?? '';
    segment.push(line.slice(0, line.length - hard.length).trim());
    if (last || hard) {
      const pieces = linesOf(segment.join(' '));
      pieces[pieces.length - 1] += hard;
      out.push(...pieces);
      segment.length = 0;
    }
  }
  return out.map((piece, i) => (i ? rest : first) + piece);
}

function units(block: string[]) {
  const result: Unit[] = [];
  for (const line of block) {
    const current = result.at(-1);
    const item = line.match(ITEM);
    // Only a bullet or a list starting at 1 may interrupt a paragraph.
    if (item && !RULE.test(line) && (!current || item[1].length < current.rest.length || /^([-+*]|0*1[.)])$/.test(item[2]))) {
      const first = item[1] + item[2] + item[3];
      result.push({ first, rest: ' '.repeat(first.length), lines: [line.slice(first.length)] });
    } else if (current) {
      current.lines.push(line);
    } else {
      const indent = line.match(/^\s*/)![0];
      result.push({ first: indent, rest: indent, lines: [line] });
    }
  }
  return result;
}

export function reformat(source: string) {
  const lines = source.split('\n');
  const output = [];
  let i = 0, references = false, listIndent = null;
  if (lines[0].trim() === '---') {
    const end = lines.findIndex((line, k) => k > 0 && ['---', '...'].includes(line.trim()));
    if (end >= 0) {
      i = end + 1;
      output.push(...lines.slice(0, i));
    }
  }
  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(FENCE)?.[1];
    if (fence || DISPLAY_MATH.test(line)) {
      const close = fence ? new RegExp('^\\s*' + fence[0] + '{' + fence.length + ',}\\s*$') : DISPLAY_MATH;
      output.push(lines[i++]);
      while (i < lines.length) {
        output.push(lines[i++]);
        if (close.test(lines[i - 1])) break;
      }
      continue;
    }
    if (HEADING.test(line)) {
      references = REFERENCES.test(line);
      listIndent = null;
      output.push(lines[i++]);
      continue;
    }
    if (!line.trim()) {
      output.push(lines[i++]);
      continue;
    }
    const start = i;
    while (i < lines.length && lines[i].trim() && !FENCE.test(lines[i]) &&
           !DISPLAY_MATH.test(lines[i]) && !HEADING.test(lines[i])) i++;
    const block = lines.slice(start, i);
    const indent = line.length - line.trimStart().length;
    const item = line.match(ITEM);
    const code = indent >= 4 && !item && (listIndent === null || indent >= listIndent + 4);
    if (item) listIndent = item[1].length + item[2].length + item[3].length;
    else if (!indent) listIndent = null;
    const table = block.some((row, k) => k && TABLE_DELIMITER.test(row) && block[k - 1].includes('|'));
    if (references || code || table || block.some((row) => VERBATIM_START.test(row)) || RULE.test(line) ||
        (block.length > 1 && SETEXT.test(block.at(-1)!)) || line.trimStart().startsWith('>')) {
      output.push(...block);
    } else {
      for (const unit of units(block)) output.push(...rewrap(unit));
    }
  }
  return output.join('\n');
}

function projectDocuments() {
  const root = resolve(import.meta.dirname, '..');
  // A source ZIP has no index and may itself be unpacked inside an unrelated checkout.
  const names = existsSync(join(root, '.git'))
    ? execFileSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean)
    : globSync(['*.md', 'docs/**/*.md', '.agents/**/*.md'], { cwd: root });
  return names.map((name) => join(root, name)).filter((path) => lstatSync(path).isFile());
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const { values: { check }, positionals } = parseArgs({ options: { check: { type: 'boolean' } }, allowPositionals: true });
  for (const path of positionals.length ? positionals : projectDocuments()) {
    const source = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
    const formatted = reformat(source);
    if (source === formatted) continue;
    console.log(path);
    if (check) process.exitCode = 1;
    else writeFileSync(path, formatted);
  }
}
