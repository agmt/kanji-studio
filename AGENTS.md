# Working on the kanji app

Start with the [constitution](docs/constitution.md) and the [README](README.md).
The README gives the build and update commands.
Before you change existing behavior, read the relevant [roadmap](docs/plan.md) section and [decision register](docs/AI_DECISIONS.md) entries.

## Task guides

Read each applicable guide in full before you start the work.
Keep every instruction in this file and its guides.
Do not add skills or instructions for only one agent tool, so that every tool follows the same rules (the owner said “Remove all skills from this repo”).

| Work | Guide |
| --- | --- |
| Any session, including Git, worktrees, checks before a push, and subagents | [How a session works](.agents/working.md) |
| Report to the owner, ask a question, put a decision in the owner's inbox, or describe open items | [Reporting and asking](.agents/reporting.md) |
| Turn the owner's corrections into rules when the owner says “habits” | [Habits learned from the owner's words](.agents/habits.md) |
| Prepare, build, serve, or review a branch | [Build and review](.agents/build.md) |
| Write regression tests or check a change | [Writing and running tests](.agents/testing.md) |
| Choose a module, share behavior, write comments, or define the scope of a pull request | [Code organization and comments](.agents/code.md) |
| Diagnose unexpected behavior in Git, GitHub, Markdown, or the development host | [Things that bite](.agents/pitfalls.md) |

## Every task has one record on the board

Each change to the app, data, build, or deployment has one record on the **Development** board.
The record is the description of the pull request.
Do not open an issue if the pull request can describe everything (the owner said “not create an issue if everything can be described in MR - github allows MR to be in kanban”).
For changes to instructions or documents alone, open a pull request with an empty description.
Describe the change in the title.

Open an issue only for work that no single pull request can describe:

- A check, review, or measurement that changes no file.
- A task that needs more than one pull request.
- A defect or a question for the owner that remains outside the pull request.
- A [fault in a third-party source](#other-projects-and-dictionary-corrections).

If a task has an issue, the issue is the record.
Keep an issue current until the owner closes it.
Keep a description current until the owner merges the pull request and you check the deployment.

- Use one record per task.
  For each later round, add a dated entry to the same record.
- Record the problem, approach, work, measurements, results of checks, and a State line.
  In an issue, also list the pull requests.
  Update the body and the label in the same action.
- For an issue, use `Ready to develop` before work starts and `In progress` during development.
  Use `In review` on the record when you open a pull request.
  Use `In QA` only after the owner merges all related pull requests and the task has no open items.
- Keep undecided items out of `In QA`.
  If the main task is complete, you can move those items to a new issue.
- Only the owner closes issues or applies `Deployed`, `Won't fix`, and `Postponed`.
  Leave `Backlog` and unlabelled issues for the owner to assess.

## One branch and one pull request per session

Keep all project work in Git.
Include product decisions, working rules, tool configuration, tests, and deployment recipes.

1. Fetch the default branch.
2. Check existing branches and open pull requests.
3. Create a topic branch in [its own worktree](.agents/working.md#a-worktree-for-each-task).
4. Open a pull request against the default branch, including for documentation changes.

Include all tasks from the session in that pull request unless the owner requests a separate one.
Give each task its own section in the description, unless the task has an issue.
After the owner merges the pull request, use a new branch and pull request for subsequent work.

The owner reviews and merges changes.
Never push directly to the default branch or rewrite its history.
Create a release tag only at the owner's request.

- Name every behavior change in the title.
  The owner uses the title to judge the pull request.
- For a documentation-only change, leave the description empty.
  For a task without an issue, write its [record](#every-task-has-one-record-on-the-board) in the description.
  For a task with an issue, write only `Tracking issue: #N`, never `Closes`.
  Add `Review build:` and the link to the [`kanji-studio-review` artifact](.agents/build.md#preview-a-pull-request) from the **Kanji Studio** workflow run.
  Put a blank line between entries.
- When the target changes, rebase the session branch onto it.
  Never merge the target into the session branch.
  Preserve other contributors' work.
  If an authorized rebase requires a remote update, push with a lease.

## Commits

Use a conventional-commit subject.
Keep the body to about three lines.
Explain why the change matters when the diff alone cannot show the reason.

Use the configured Git identity.
Omit co-author lines and session links from commit messages.

Each bug fix needs two commits that pass all checks.

1. Add tests that reproduce the current incorrect behavior.
   Mark each incorrect expectation with a `ToDo: expected: <correct>` comment.
2. Fix the bug.
   Update the expectations to match the intended results.
   Remove the markers so the diff shows exactly how the behavior changes.

Never commit a failing test before its fix.
If the bug exists on the default branch, describe its cause and effect in the task's record.
Include both commits in the session's pull request.
If the pull request introduces a fault, fix it in that pull request without a new issue.

Before you push, combine work-in-progress commits into the shortest history in which every commit passes.
Keep both commits for each bug fix.
Use one commit for each other task.
Keep a formatter run over existing files in a separate commit.

## Other projects and dictionary corrections

AI agents must never open issues, pull requests, or merge requests in other projects.
This includes dictionary repositories, dependencies, forks, and other repositories under the same owner.
Keep proposed changes and supporting evidence in kanji-studio for the owner to review and submit upstream.

For a fault in a third-party dictionary, data set, or program, open an issue here with the `3rd_party improvement` label.
Include the cause, proposed correction, and evidence.

## A review writes no file of its own

- Keep review, audit, and verification reports and lists of findings out of the tree.
  Record the checks and their results in the task's record.
- Fix document errors in the affected document during the same task.
- Do not silently fix code defects outside the request.
  Add each defect to the checklist in the task's record.
  When work on that defect starts, give it its own record.
- If the task has no record, immediately open an unlabelled issue for each finding that needs the owner's attention.
  Include the exact locations, lettered options, and a recommendation.

## Say where a thing is

Write for readers who have neither the file nor the app open.
In reports, issues, pull requests, commit bodies, and documents, identify the exact location.
Name the file or page and the field, control, or block.
State what it holds and the value in this case.

- In session replies and discussions on issues or pull requests, link to the code as `path:line`.
  Quote the function name and the few lines that implement the behavior.
  Readers can still identify the code after the lines move.
- In repository files, name the file and the function, component, constant, or variable.
  Omit line numbers because unrelated edits can change them.
- Give the exact name and location of each setting, page, button, or column as the learner sees it.
- Inside brackets, leave a space on each side of an address, as in `( https://… )`.
  This keeps parsers from including the bracket in the address.

## A session reports its own task

Report only the issues, pull requests, and workflow runs of this session.
Other sessions report their own work, even when the tasks overlap.

Coordinate directly with other sessions on the same repository.
For example, agree on who renumbers rows in `docs/decisions/` without involving the owner.
If a message changes your work, apply the change and report it in one line.

When the owner merges your pull request, tell every live session.
When another session reports a merge, rebase your open branch onto the new default branch.
Squash your branch and report both actions in one line.

## Before pushing and handing off

- Check each claim before you make it.
  Measure each value before you quote it.
  Say what you could not check.
- Cover every page, practice mode, and viewport that the request applies to.
  Compare the result with each number that the request names, such as the count of languages (the owner said “I've asked to show 17”).
- Inspect the diff and file count against the target branch.
  Keep generated builds, downloads, browser profiles, exported progress, test output, and credentials out of Git.
  Track the source, lockfiles, source pins, and scripts that reproduce the result.
- Run the [tests](.agents/testing.md) for the affected code.
  Lint changes to the GitHub Actions workflow as the [session guide](.agents/working.md#before-a-push) describes.
  Check user-facing behavior in a browser.
  For layout changes, include a phone viewport.
  For storage changes, use existing saved progress.
- Deploy through the workflow in the repository.
  Follow the session's workflow run to completion.
  Check the published build before you call it ready.
  Report the pull request, workflow run, review build, and any checks that remain for the reviewer.
- End the report with the work you completed and what remains.
  Do not end with an offer or a question about continuing.

## Code, content and project memory

- Keep changes within the scope of the pull request.
  Reuse existing build and test commands.
  When you change a label, preserve caller behavior, saved values, and field identifiers.
  Test regressions through the normal entry point.
  Retain existing test coverage.
- Prefer established libraries with maintained releases, tests, and redistributable licences.
  Change dependency versions deliberately.
  Limit lockfile changes to the task.
- Use names that learners understand.
  Explain specialist terms at the controls that use them.
  Keep meanings, readings, examples, and strokes traceable to their sources.
  Preserve upstream credits and licences in the app and the data distribution.
- Record owner decisions in the constitution.
  Follow the [decision register](docs/AI_DECISIONS.md) rules for behavior, thresholds, and interpretations you choose independently.
- Record what the session learns in the repository and the task's record.
  Save a note in an agent's local memory only when the owner explicitly requests it.
  Remove a task-specific note after the owner merges the pull request for that task.

## Documents

Record each fact, number, procedure, or decision once in the location below.
Link to that location from other documents.
Update the record in the same pull request as the change.

| What | Where |
| --- | --- |
| Product requirements from the owner | [constitution](docs/constitution.md) |
| Build and update commands | [README](README.md) |
| Practice modes and learner settings | [practice guide](docs/practice.md) |
| Tests and deployment | [test guide](.agents/testing.md) and [build guide](.agents/build.md) |
| A choice an AI session made without asking | a row of [`docs/decisions/`](docs/AI_DECISIONS.md) |
| Sources, credits, licences, and steps to reproduce an imported file | [attribution record](docs/attribution.md) |
| Measured coverage of each free data source | [data survey](docs/data-sources.md) |
| Plans for future work | [roadmap](docs/plan.md) |
| Session rules | this file and its guides |
| Known problems and how to avoid them | [Things that bite](.agents/pitfalls.md) |
| Task status, measurements, and open items | [its record](#every-task-has-one-record-on-the-board) |

- Describe the current state.
  Keep history in Git, pull requests, and issues.
  Replace obsolete statements in place.
  Omit historical "until" clauses, accounts of discoveries, and test counts.
  For a value that changes with the code, name the constant instead of its current value.
- Within Markdown paragraphs and list items, end a line after each `. `, `? `, `! `, `; `, and `: `.
  Do not break lines elsewhere.
  This limits each change to the affected clauses.
  `npm run format:markdown` formats tracked files this way.
  `npm test` fails if a file breaks this rule.
- Use ASCII for the names of variables, functions, types, files, folders, and branches.
- Write in plain English, in the short sentences of ASD-STE100:
  one fact or instruction in each sentence, common words, and the active voice.
  Keep the README to setup, builds, and upgrades, and link the guides for the rest (the owner said “Make it very short and very helpful, without water”).
  Explain the mechanism before you give the numbers.
  Keep host paths and scratch directories out of all pushes.
  Name only the credited authors of a source.
