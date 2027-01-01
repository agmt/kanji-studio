# Reporting to the owner and asking

Use this guide for reports, questions, issues, and descriptions of pull requests.
Follow [`AGENTS.md`](../AGENTS.md) first, especially “Say where a thing is” and “A session reports its own task”.

## Words

- Write for a reader who does not know the code or the names you use during the session.
  Explain each term the first time you use it.
  Say what it means, what it does, and where the learner sees it.
- State the result with the evidence, as in “The old file is gone (404)”.
  Explain what a status code or count proves.
- GitHub uses `#14` for an issue or a pull request.
  For other numbers, write “row 14”, “stroke 14”, or “card 14” in issues, pull requests, and documents.
- Describe each step of an algorithm in plain English.
  Explain what it compares, what it accepts or rejects, and what the learner sees next.
- Identify each threshold, limit, or setting precisely.
  For example, the placement minimum is `settings.endpointPrecision` in `web/src/WritingPad.tsx`.

## Questions put to the owner

Ask every question in the tool's question dialog, never only in the text of a reply (the owner said “Always ask in dialog”).
If the owner asks for an explanation in the dialog, explain in the reply and ask again in the dialog.
Give each decision its own question.
First, check the [constitution](../docs/constitution.md) for an answer.
Give the owner enough information to decide from the question alone.

1. Start with one direct question, such as “Is X acceptable given Y?”
2. Name the page and control, such as **Kanji script** at the top of the study desk.
3. Explain the purpose in one sentence before you quote any code.
4. Say what changed and why.
5. Give the measured effect.
6. Explain how each option affects the learner.
   Use a small table for two or more options.
7. Give your recommendation and state what answer you need.

When the owner asks why the code works a particular way, first look for the reason.
Use `git log -S` and `docs/decisions/`.
Say whether you found a record of the reason.
Distinguish constraints of browser interfaces, file formats, or licences from limits a build step could remove.
If a build step could remove a limit, propose it.

The owner chooses the names that learners see.

- If you need the owner to approve a name, offer three or four options.
  Show each option in context.
  Recommend one and say whether it changes the stored value.
- If the owner asks only for a suggestion during a task, use the recommended name.
  List the alternatives in your reply.
  Record the options in a row of `docs/decisions/`.

## The owner's inbox of decisions

The board's first list, **Needs decision**, is the owner's inbox.
It holds every issue and pull request that waits for an answer from the owner.
The owner clears it in minutes and takes most recommendations as they are.

- Give it the label `Needs decision` in addition to its column label.
- Start the body with the questions.
  An issue that collects questions starts with the table that [“Issues that collect questions”](#issues-that-collect-questions) describes.
  Any other issue or pull request starts with a section `## Decisions needed`.
  It has one numbered line for each question.
  Each line ends with `**Recommended: (x) <the option>.**` and links to the question's section below.
- The owner answers in a comment by number and letter, such as “1 b, 2 a”, or “as recommended” for all.
- Add the label in the same update that writes the question into the body.
  Remove it in the update that records the last answer.
  Quote the owner's answer verbatim.
- A question that you ask only in the dialog gets no label.
  Wait for its answer there.

## Open items

Use this format for each open item in a [task's record](../AGENTS.md#every-task-has-one-record-on-the-board) and each reply about remaining work.

- Start with “In short”.
  Explain who the item affects, what happens, why, and what stays the same.
  For a learner-facing item, name the page and control.
- Explain how to reproduce it.
  Identify the failing test, unmet requirement, or decision that needs clarification.
- Quote the cause and link to it as `path:line`.
- Label the options (a), (b), and so on.
  Describe the cost and effect of each option.
- Recommend one option.
  Support any numbers with measurements.

Require screenshots only for visible changes.
Show the affected page and each visual option at the same viewport.
For nonvisual changes, give the relevant command and result, test output, or measurements.

Leave the items unchecked until the owner chooses.

## Issues that collect questions

Use this order for an issue that collects questions.

1. Write a Problem paragraph.
2. Add a table with the header `| # | Question | Page | Recommended |` and one row per question.
3. Add a section `### N. <question>` for each question.
   Give the exact locations and lettered options.
   Include the line `**Recommended: (x).**` with the reason.
4. End with a State section.

Use `(b) <the option>` in the Recommended cell while the question is open.
When work starts, add `taken up in pull request #M`, or `taken up in issue #N` if the task has an issue.
After the merge, change `taken up` to `done`.

When the owner changes, narrows, or clarifies an answer, update the original row in every record.
Keep the owner's words verbatim.
Each row must make sense on its own.

## Numbers, ids and pointers

- Measure each reported value on the version of the page or build you describe.
  For an illustration, use a format such as `<n> of 2,136` or omit the number.
- If two results disagree, compare each with an independent reference before you say either result is wrong.
  A pinned source file or a downloadable table can serve as the reference.
- Copy commit IDs, workflow run numbers, and pull request numbers from commands you run in the session.
  Use `git log --oneline -1 <branch>`, `gh run list`, or `gh pr list`.
  If you lack a number, say so or omit it.
- Before you tell the owner where to find something, search that location.
  Copy any draft, command, or list for later use into the task's record verbatim.
  A chat reply alone does not suffice.
- Describe each test from its file.
  Use `grep -n "^test(" tests/*.spec.ts` to list the browser tests.
- If a finding belongs in a document, update the document first.
  Use that text to update the task's record in the same step.

## Links to other repositories

Link to code or data at a full commit ID or tag.
Include line anchors when useful, as in the [attribution record](../docs/attribution.md).
A branch link can point to different content after the next push.

## When the owner cannot see a thing

If the owner asks again for an existing feature, investigate why the owner cannot see it before you reply.
Common causes include an older Pages deployment, a cached file, and saved progress that changes the path through the app.

Reproduce the owner's situation with the older files or a profile from before the change.
Show the results before and after the change.
[Build and review](build.md) explains how to check dictionary languages and coverage.
