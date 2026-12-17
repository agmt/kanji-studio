import assert from 'node:assert/strict';
import test from 'node:test';
import { clean, claudeWords, codexWords, readClaude, readCodex, type Project } from './owner-messages.ts';

test('a long message is cut with the count of what was left out, and reminders and pasted text are dropped', () => {
  assert.equal(clean('abcdef', 4), 'abcd […2 more characters]');
  assert.equal(clean('Fix it<system-reminder>internal</system-reminder>', 100), 'Fix it');
  assert.equal(clean('See <pasted_content id="1">log lines</pasted_content id="1"> here', 100), 'See [pasted text] here');
  assert.equal(clean('<command-name>/model</command-name>\n<command-message>model</command-message>\n<command-args>opus</command-args>', 100), '/model opus');
});

test('Claude Code: what the owner typed and answered is kept, the tools’ output and the meta lines are not', () => {
  assert.equal(claudeWords({ type: 'user', origin: { kind: 'human' }, message: { content: 'Use TypeScript.' } }, 100), 'Use TypeScript.');
  assert.equal(claudeWords({ type: 'user', origin: { kind: 'human' }, message: { content: [{ type: 'text', text: 'One' }, { type: 'image' }, { type: 'text', text: 'Two' }] } }, 100), 'One\nTwo');
  assert.equal(claudeWords({ type: 'user', message: { content: 'This session is being continued…' } }, 100), null);
  assert.equal(claudeWords({ type: 'user', origin: { kind: 'human' }, isMeta: true, message: { content: 'caveat' } }, 100), null);
  assert.equal(claudeWords({ type: 'assistant', message: { content: 'Done.' } }, 100), null);
  const answer = { type: 'user', toolUseResult: {}, message: { content: [{ type: 'tool_result', content: 'The user answered: "Which?"="This one"' }] } };
  assert.equal(claudeWords(answer, 100), 'The user answered: "Which?"="This one"');
  const refusal = { type: 'user', toolUseResult: {}, message: { content: [{ type: 'tool_result', content: [{ type: 'text', text: 'The tool use was rejected. the user said: not on master' }] }] } };
  assert.equal(claudeWords(refusal, 100), 'not on master');
  const output = { type: 'user', toolUseResult: {}, message: { content: [{ type: 'tool_result', content: 'exit 0' }] } };
  assert.equal(claudeWords(output, 100), null);
});

test('Claude Code: the session takes the title the owner gave it over the generated one', () => {
  const session = readClaude('c0', [
    { type: 'ai-title', aiTitle: 'Generated' },
    { type: 'custom-title', customTitle: 'Named' },
    { type: 'ai-title', aiTitle: 'Later' },
    { type: 'user', origin: { kind: 'human' }, timestamp: '2026-12-09T11:12:00Z', gitBranch: 'master', message: { content: 'Hello' } },
  ], 100);
  assert.deepEqual(session, { id: 'c0', tool: 'Claude Code', title: 'Named', said: [{ when: '2026-12-09T11:12:00Z', branch: 'master', text: 'Hello' }] });
});

const user = (...texts: string[]) => ({
  type: 'response_item', timestamp: '2026-12-12T05:32:37Z',
  payload: { type: 'message', role: 'user', content: texts.map(text => ({ type: 'input_text', text })) },
});

test('Codex: the owner’s text and answers are kept, the injected instructions and environment are not', () => {
  assert.equal(codexWords(user('# AGENTS.md instructions for /repo\n\n<INSTRUCTIONS>…</INSTRUCTIONS>', '<environment_context>\n<cwd>/repo</cwd>\n</environment_context>'), 100), null);
  assert.equal(codexWords(user('Review this project'), 100), 'Review this project');
  const reply = '<send_user_message_question_reply>\n[{"answer":"Prepare a clean snapshot","question":"How should I prepare the history?","questionItemId":"x"}]\n</send_user_message_question_reply>';
  assert.equal(codexWords(user(reply), 100), 'Asked: How should I prepare the history?\nAnswered: Prepare a clean snapshot');
  assert.equal(codexWords({ type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Done' }] } }, 100), null);
  assert.equal(codexWords({ type: 'event_msg', payload: { type: 'user_message', message: 'twice' } }, 100), null);
});

const project: Project = { checkouts: ['/home/me/kanji-app', '/tmp/kanji-app-task'], repository: 'https://git.example.org/group/kanji-app.git' };
const meta = (payload: object) => ({ type: 'session_meta', payload: { id: 's1', cwd: '/home/me/kanji-app', source: 'vscode', thread_source: 'user', git: { branch: 'master' }, ...payload } });

test('Codex: a session counts when it ran in a checkout or on the repository, never a subagent’s', () => {
  const titles = new Map([['s1', 'Define the constitution']]);
  assert.deepEqual(readCodex([meta({}), user('Use one tool')], project, titles, 100),
    { id: 's1', tool: 'Codex', title: 'Define the constitution', said: [{ when: '2026-12-12T05:32:37Z', branch: 'master', text: 'Use one tool' }] });
  assert.equal(readCodex([meta({ cwd: '/tmp/kanji-app-task/web' }), user('x')], project, titles, 100)?.said.length, 1);
  assert.equal(readCodex([meta({ cwd: '/elsewhere', git: { repository_url: 'https://git.example.org/group/kanji-app' } }), user('x')], project, titles, 100)?.said.length, 1);
  assert.equal(readCodex([meta({ cwd: '/home/me/kanji-app-old' }), user('x')], project, titles, 100), null);
  assert.equal(readCodex([meta({ cwd: '/home/me/other-app', git: { repository_url: 'https://git.example.org/group/other-app.git' } }), user('x')], project, titles, 100), null);
  assert.equal(readCodex([meta({ thread_source: 'subagent', source: { subagent: {} } }), user('Install the skill')], project, titles, 100), null);
});
