# Code organization and comments

| Concern | Owner |
| --- | --- |
| Ordered stroke comparison and thresholds | `web/src/strokes.ts` |
| App shell, hash routes, library search, preferences, progress and the Data sources page | `web/src/main.tsx` |
| Desk and library tiles | `web/src/Desk.tsx` |
| Study list picker and custom list editor | `web/src/StudyList.tsx` |
| Decks, answer checking and session review | `web/src/Practice.tsx` |
| The practice modes' icons, glyphs and descriptions, shared by the study desk and the menu | `web/src/practiceModes.ts` |
| Pointer input and writing feedback | `web/src/WritingPad.tsx` |
| Dictionary entries, components and examples | `web/src/KanjiEntry.tsx` |
| A meaning in the learner's language, with its English fallback and its label | `web/src/Gloss.tsx` |
| Shared types, defaults and dictionary access | `web/src/model.ts` |
| IndexedDB and JSON export | `web/src/storage.ts` |
| Data acquisition and preparation | `tools/`, with maintained source extracts in `content/` |
| Pinned source versions and download checksums | `SOURCES` and the version constants in `tools/sources.ts` and the edition pins in `content/wiktionary/kaikki_sources.json`. The [build guide](build.md#moving-a-pinned-source) lists all source version records. |
| Markdown line format | `tools/format-markdown-lines.ts` |
| Shared kanji display preference and control | `web/src/KanjiStyle.tsx` |
| Browser styling and distributed visual assets | `web/src/style.css` and `web/assets/` |

Extend the module that owns the behavior.
For example, both the standalone kanji page and a practice review render the same dictionary entry component.
Preserve input order where it carries meaning, especially for strokes, component ranges and the characters of a compound.
Keep dictionary spellings and storage identifiers stable when a display label or typeface changes.
Put new defaults for saved settings in the shared model so existing browser profiles use them.
For third-party data and fonts, pin the source.
Preserve its licence and credits.
In the [attribution record](../docs/attribution.md), explain how to reproduce any transformed assets.

## What a pull request holds

- Limit the pull request to the work in its title.
  Unrelated changes make it hard to review or omit one change independently.
- A later request can add a behavior change to a pull request for tests or documents.
  If this happens, tell the owner immediately and offer a separate pull request.
- For a request to check or measure something, report the results and record them in an issue.
  Do not change behavior.
  Do not commit proposals that still need the owner's decision.
- Fix similar gaps in the same pull request when the file, mechanism, and goal all match the task.
  Report those fixes as complete.
  For other defects, follow [`AGENTS.md`, “A review writes no file of its own”](../AGENTS.md#a-review-writes-no-file-of-its-own).
  Ask the owner about choices with real trade-offs.

## Dependencies, versions and the build

- Change a version only when the task concerns that version.
  This includes image tags, entries in `package.json` or a lockfile, and data source pins.
- Never revert a version by hand to fix a problem.
  The `test:e2e:image` script in `package.json` uses the installed version of `@playwright/test` for the Playwright image.
  If two versions that must match differ, explain the problem and the necessary update.
  Ask the owner before you change those versions.
- Before you add another CI job, image, or tool, check whether an existing one meets the need.
  The owner prefers one image and one job to separate optimisations for each job.
- Make builds and pipelines work the same way on every host and runner.
  Each job must build what it needs without relying on a particular machine's cleanup or runner cache.
- For more than two commands, write a script in `tools/` or add an entry to `scripts` in `package.json`.
- Keep a file, cache, checksum, or build step only for a case in which it helps.
  Name that case where the item is described.
  Remove an item that has no such case, or propose its removal when it is outside the work of the pull request (the owner said “What is the scenario when it helps”, “Remove hash mechanism, it is useless”).

## File names

Give each file a name that says what it holds.
A reader must not need to open the file to learn what it is for.
To rename a file, offer the owner two or three names, recommend one, and wait for the answer (the owner said “ask me how to rename with suggestions”).

## Comments

Place a short comment next to the decision it explains.
Document an invariant, a source convention, a unit, or the reason for a non-obvious choice.
For example, the comment above `Math.fround` in `web/src/strokes.ts` explains why rounding matters at score thresholds.

If a test requires a specific input to reproduce the behavior, explain why.
Use descriptive names for ordinary control flow.
Put learner instructions in the interface.
Keep build instructions in the build guide and lasting design choices in the [decision register](../docs/AI_DECISIONS.md).
When behavior changes, update or remove the related comment.
