// The owner's own words in this project's agent sessions on this machine, for the habits guide (.agents/habits.md):
// what the owner typed and answered to a session's questions, session by session, from Claude Code's transcripts and
// Codex's session logs, without the tools' output, the instructions and context the tools inject, the pasted text, the
// sessions' messages to each other or the prompts of subagents.
//
//   npx tsx tools/owner-messages.ts --since 2026-12-01 [--until 2026-12-14] [--max-chars 1500]
//   npx tsx tools/owner-messages.ts --session <id>     one session alone
//   npx tsx tools/owner-messages.ts --list             the sessions, each with its time span, count of messages and title

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { isMain, ROOT } from './sources.ts';

type Entry = Record<string, any>;
export type Said = { when: string; branch: string; text: string };
export type Session = { id: string; tool: 'Claude Code' | 'Codex'; title: string; said: Said[] };
export type Project = { checkouts: string[]; repository: string };

export function clean(text: string, limit: number) {
  let kept = text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
    .replace(/<pasted_content[^>]*>[\s\S]*?<\/pasted_content[^>]*>/g, '[pasted text]');
  const command = /<command-name>([\s\S]*?)<\/command-name>/.exec(kept);
  if (command) kept = `${command[1]} ${/<command-args>([\s\S]*?)<\/command-args>/.exec(kept)?.[1] ?? ''}`;
  kept = kept.trim();
  return kept.length <= limit ? kept : `${kept.slice(0, limit)} […${kept.length - limit} more characters]`;
}

// Claude Code: a message the owner typed carries `origin.kind` human; an answer to a question or the words given with
// a refused tool call come back as a tool's result.
export function claudeWords(entry: Entry, limit: number): string | null {
  if (entry.type !== 'user' || entry.isMeta || entry.isSidechain) return null;
  const content = entry.message?.content;
  if ('toolUseResult' in entry) {
    const text = (Array.isArray(content) ? content : []).filter(block => block?.type === 'tool_result')
      .map(block => typeof block.content === 'string' ? block.content
        : (Array.isArray(block.content) ? block.content : []).map((part: Entry) => part?.text ?? '').join(' '))
      .join(' ');
    if (text.startsWith('The user answered') || text.includes('the user said:')) {
      return clean(text.replace(/^[\s\S]*?the user said:\s*/, ''), limit) || null;
    }
    return null;
  }
  if (entry.origin?.kind !== 'human') return null;
  const text = typeof content === 'string' ? content
    : (Array.isArray(content) ? content : []).filter(block => block?.type === 'text').map(block => block.text ?? '').join('\n');
  return clean(text, limit) || null;
}

function answers(json: string) {
  try {
    return (JSON.parse(json) as { question?: string; answer?: string }[])
      .map(reply => `Asked: ${reply.question ?? ''}\nAnswered: ${reply.answer ?? ''}`).join('\n');
  } catch {
    return json.trim();
  }
}

// Codex: the owner's text is a user message's plain input; the AGENTS.md instructions and the environment come as
// user messages too, each wrapped in its own tag, and an answer to a question as `send_user_message_question_reply`.
export function codexWords(entry: Entry, limit: number): string | null {
  const payload = entry.payload;
  if (entry.type !== 'response_item' || payload?.type !== 'message' || payload.role !== 'user') return null;
  const parts: string[] = [];
  for (const item of Array.isArray(payload.content) ? payload.content : []) {
    if (item?.type !== 'input_text' || typeof item.text !== 'string') continue;
    const reply = /^\s*<send_user_message_question_reply>([\s\S]*?)<\/send_user_message_question_reply>\s*$/.exec(item.text);
    if (reply) parts.push(answers(reply[1]));
    else if (!/^\s*(?:# AGENTS\.md instructions|<[a-z_]+>)/.test(item.text)) parts.push(item.text);
  }
  return clean(parts.join('\n'), limit) || null;
}

function lines(path: string): Entry[] {
  return readFileSync(path, 'utf8').split('\n').flatMap(line => {
    try { return [JSON.parse(line) as Entry]; } catch { return []; }
  });
}

export function readClaude(id: string, entries: Entry[], limit: number): Session {
  let title = '', named = false;
  const said: Said[] = [];
  for (const entry of entries) {
    if (entry.type === 'custom-title') [title, named] = [entry.customTitle ?? title, true];
    else if (entry.type === 'ai-title' && !named) title = entry.aiTitle ?? title;
    const text = claudeWords(entry, limit);
    if (text) said.push({ when: entry.timestamp ?? '', branch: entry.gitBranch ?? '', text });
  }
  return { id, tool: 'Claude Code', title, said };
}

const normal = (url: string) => url.trim().replace(/\.git$/, '').replace(/\/+$/, '').toLowerCase();

// A Codex session belongs to the project when it ran in one of its checkouts or on its repository; a subagent's log
// repeats its parent's messages and carries the parent's words to it, so it is left out.
export function readCodex(entries: Entry[], project: Project, titles: Map<string, string>, limit: number): Session | null {
  const meta = entries.find(entry => entry.type === 'session_meta')?.payload;
  if (!meta || meta.thread_source === 'subagent' || typeof meta.source === 'object') return null;
  const inCheckout = project.checkouts.some(path => meta.cwd === path || String(meta.cwd ?? '').startsWith(path + sep));
  const onRepository = meta.git?.repository_url && normal(meta.git.repository_url) === normal(project.repository);
  if (!inCheckout && !onRepository) return null;
  const said: Said[] = [];
  for (const entry of entries) {
    const text = codexWords(entry, limit);
    if (text) said.push({ when: entry.timestamp ?? '', branch: meta.git?.branch ?? '', text });
  }
  return { id: meta.id, tool: 'Codex', title: titles.get(meta.id) ?? '', said };
}

function git(...args: string[]) {
  const done = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (done.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${done.stderr}`);
  return done.stdout.trim();
}

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

function sessions(limit: number): Session[] {
  // Claude Code keeps a project's transcripts under its main checkout's path, every other character a hyphen.
  const main = dirname(git('rev-parse', '--path-format=absolute', '--git-common-dir'));
  const claudeHome = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
  const claudeDir = join(claudeHome, 'projects', main.replace(/[^A-Za-z0-9]/g, '-'));
  const found = filesUnder(claudeDir).filter(path => dirname(path) === claudeDir && path.endsWith('.jsonl'))
    .map(path => readClaude(basename(path, '.jsonl'), lines(path), limit));
  const codexHome = process.env.CODEX_HOME || join(homedir(), '.codex');
  const project: Project = {
    checkouts: git('worktree', 'list', '--porcelain').split('\n').filter(line => line.startsWith('worktree '))
      .map(line => line.slice('worktree '.length)),
    repository: git('remote', 'get-url', 'origin'),
  };
  const index = join(codexHome, 'session_index.jsonl');
  const titles = new Map(existsSync(index) ? lines(index).map(entry => [entry.id, entry.thread_name] as [string, string]) : []);
  for (const path of filesUnder(join(codexHome, 'sessions')).filter(path => path.endsWith('.jsonl'))) {
    const session = readCodex(lines(path), project, titles, limit);
    if (session) found.push(session);
  }
  return found.filter(session => session.said.length)
    .sort((a, b) => a.said[0].when.localeCompare(b.said[0].when));
}

function main() {
  const { values } = parseArgs({
    options: {
      since: { type: 'string' }, until: { type: 'string' }, session: { type: 'string' },
      'max-chars': { type: 'string', default: '1500' }, list: { type: 'boolean' },
    },
  });
  if (!values.since && !values.session && !values.list) {
    console.error('Usage: npx tsx tools/owner-messages.ts --list | --since <day> [--until <day>] | --session <id>');
    return 2;
  }
  const since = values.since ?? '';
  const until = values.until ? new Date(Date.parse(values.until) + 86_400_000).toISOString().slice(0, 10) : '9';
  for (const session of sessions(Number(values['max-chars']))) {
    if (values.session && session.id !== values.session) continue;
    const said = session.said.filter(item => since <= item.when && item.when < until);
    if (!said.length) continue;
    if (values.list) {
      console.log(`${session.id}  ${said[0].when.slice(0, 16)} – ${said.at(-1)!.when.slice(0, 16)}  ${String(said.length).padStart(4)}  ${session.tool}: ${session.title}`);
      continue;
    }
    console.log(`\n=== ${session.id}  ${session.tool}: ${session.title}`);
    for (const item of said) console.log(`\n[${item.when.slice(0, 16).replace('T', ' ')} UTC, ${item.branch}]\n${item.text}`);
  }
  return 0;
}

if (isMain(import.meta.url)) process.exitCode = main();
