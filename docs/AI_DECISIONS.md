# Decisions made without asking the owner

The [constitution](constitution.md) records the owner's requirements.
The tables in `docs/decisions/` list the choices and interpretations an AI session made independently.
Each section has its own file.
The owner can confirm or change these decisions.

## What a row is

A row records a choice that affects the learner and that the session made without asking the owner.
The choice can concern behavior, a threshold, a default, a data source, or the interpretation of a request.
If the request left an important choice open, briefly identify the request.
Explain what the session chose.

- Put the owner's requests, decisions, answers, and confirmations in the constitution.
- Omit bug fixes from the register.
  A separate choice within a fix can qualify for a row.
- Keep Git and session procedures, such as rebases and review rounds, in the [task's record](../AGENTS.md#every-task-has-one-record-on-the-board).

Each row has five cells.

1. **ID** identifies the decision.
2. **Decision and reason** explains the choice and why the session made it.
3. **Where** names each file and its function, component, constant, or variable.
   Omit line numbers.
4. **Known** identifies the evidence for the decision.
5. **What to confirm** identifies the choice for the owner to review.

Keep each row current.
If the decision changes, edit its row in place.
If the decision no longer applies, delete the row.
Git keeps the history.
For example, `git log -L '/^| 1\.7 |/,+1:docs/decisions/01-study-and-data.md'` lists every commit that changed row 1.7.

## The marks

The repository does not identify who chose a value.
The **Known** cell gives the evidence for each decision.

- **N** means an AI session identified the choice or interpretation as its own.
  The evidence appears in the row or in the task's record.
- **C** means only the code shows the choice.

## The sections

| Section | Choices |
| --- | --- |
| [01. Study and data](decisions/01-study-and-data.md) | Languages, examples, sessions, stroke scoring, storage, interface, and build |

## Adding a row

1. Find the highest row number in the history of the section file.
   Run `git log -p -- <file> | grep -oE '^[-+]\| [0-9]+\.[0-9]+' | sort -t. -k2 -n | tail -n 1`.
2. Use the next number after that maximum.
   Never reuse the number of a deleted row.
3. Append the row directly below the last row of the table.
   Keep all five cells on one line.
   A blank line ends the table, so later rows appear as plain text.

If two branches add rows to the same section, renumber the rows on the branch that merges second.
Continue the numbering from the default branch.
