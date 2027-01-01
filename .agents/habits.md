# Habits learned from the owner's words

The owner's corrections are the best record of how the work should go.
Most of them are said once, in one session, and then lost.
This guide turns them into rules.
It never adds a rule by itself:
the owner takes or declines each one, and the session writes only what the owner takes.

Use it when the owner says “habits” or asks what the session learned.
Use it at the end of a session, for that session's own messages.
Use it over past sessions when the owner asks, such as “habits since 2026-12-01”.

## 1. Gather the owner's words

- For the session that ends, read its own messages.
- For a span of past sessions, run `npx tsx tools/owner-messages.ts --since <day> [--until <day>]`.
  It prints what the owner typed and answered, session by session, from the Claude Code transcripts and the Codex session logs on this machine.
  It leaves out the tools' output, the instructions and context that the tools add, pasted text, and the prompts of subagents.
  `--list` names the sessions first.
- The span starts where the last run over past sessions ended.
  That pull request's title names the span's last day, such as “habits to 2026-12-14”.
  Find it with `git log --oneline --grep 'habits to'`.

## 2. Find the habits

A habit is how the owner wants the work done.
The owner says it as a correction or a preference, such as “no, …”, “always …”, “never …”, “I asked for …”, or the same request in two sessions.
The content of one task is not a habit.
For each habit:

1. Search the rules for it with `git grep -n -i '<key words>' -- AGENTS.md .agents docs/constitution.md`.
2. Sort it:
   - It is covered and the sessions follow it:
     propose nothing.
   - It is covered, but a session went against it:
     propose clearer words for the rule where it is, and quote the slip.
   - It is not covered:
     propose a new rule in the file and section where a reader of that kind of work looks.
     The table in [`AGENTS.md`, “Task guides”](../AGENTS.md#task-guides) lists the guides by topic.
     A product requirement goes to the [constitution](../docs/constitution.md).
     Write the rule in the style of that file, then its reason in a clause, then the owner's words in quotes with the pull request or issue they came from.
   - The owner overrode a rule or said that it is wrong:
     propose to change or remove it.
3. Join habits that say the same thing.
   Drop the habits of one task alone.

## 3. Put them to the owner

Ask with a multiple-choice question that allows several answers.
Put at most four habits in one question and at most four questions in one round.
Each option is one habit in a few words.
Its description names the file and section where the rule would go, and quotes the owner's words that prompted it.
If the owner rewords a habit, write it in the owner's words.
Do not propose a declined habit again for the same words.

## 4. Write those taken

Write them in the session's pull request while it is open.
Otherwise, open a pull request of instructions alone, without an issue, as [`AGENTS.md`](../AGENTS.md#every-task-has-one-record-on-the-board) says.
Its title names the rules taken.
After a span of past sessions, the title also names the span's last day, such as “habits to 2026-12-14”.
Write each rule once.
Where another file needs it, link to it in a few words.
Run `npm run format:markdown` on the files you touched.

The reply lists the habits taken, each with its file and section, and the habits declined.
