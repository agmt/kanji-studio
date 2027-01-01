# How a session works

This guide covers worktrees, commits, checks before a push, GitHub pull requests, and subagents.
Follow [`AGENTS.md`](../AGENTS.md) first.

## Starting

1. Run `git fetch origin && git remote set-head origin --auto && git log --oneline -5 origin/HEAD`.
2. Read the changes on the default branch before you edit the same files.
3. List the remote branches with `git branch -r`.
4. List open pull requests with `gh pr list`.
5. Read each guide that applies to the task.
6. Create the session branch in its own worktree.

## Decisions

Decide what the rules, the constitution, and the measurements already settle, and act on the decision.
Do not wait for the owner to push you (the owner said “Why I always need to push you, be more initiative and pro-active”).
Ask the owner only about choices with real trade-offs, as the [reporting guide](reporting.md#questions-put-to-the-owner) describes.

## A worktree for each task

Use a separate worktree in the session's scratch directory.
Other sessions can use the main checkout at the same time.
Keep the main checkout clean and on the default branch.

```sh
git worktree add -b <branch> <scratchpad>/<task> origin/HEAD && cd <scratchpad>/<task>
npm ci
```

- To reuse downloads, copy `.cache/sources/` from the main checkout to the same location in the new worktree if available.
  The build downloads missing sources.
- Each worktree uses its own `node_modules/`, `build/`, and `dist/`.
  Run `npm ci` and `npm run build` in that worktree to create them.
- A reboot or cleanup can empty the scratch directory.
  Commit each batch of edits as [Commits](#commits) describes.
- Remove the worktree when the task ends.
  After the owner merges the pull request, run `git cherry origin/HEAD <branch>`.
  Remove the local branch only if that command lists no `+`.

## Commits

- After each batch of edits passes `npm test`, commit it locally as `wip: …`.
  Commit a subagent's edits as soon as it reports.
  Never push work-in-progress commits.
  Before the push, combine them as [`AGENTS.md`, “Commits”](../AGENTS.md#commits) describes.
- Use the identity from `git config user.name` and `user.email`.
  Do not use `-c user.email=…`, `--author`, or an address from the session context or a note.
  If a commit fails because the identity is missing, stop and report the failure.
- Keep build products out of Git.
  The root `.gitignore` lists `build/`, `dist/`, `node_modules/`, `.cache/`, `test-results/`, and `playwright-report/`.
  If a build or test writes to a new folder, add that folder to `.gitignore` before `git add`.
  Include that change in the same commit.
- Before each push, inspect `git diff --stat origin/HEAD` and the file count.
  Hundreds of files or a sudden megabyte of changes can indicate a build product.
  Rewrite the session branch's own commits to remove any build products.
- Run TypeScript tools through npm with the project's local `tsx`.
  Keep the `.ts` extension and mode `100644` for scripts and imported modules in `tools/`.

## Before a push

- For every push, run `npm test` and the [browser suite](testing.md) on the finished tree.
  Include follow-up pushes.
- Make the push depend on the exit status of both checks.
  Use `npm test && <browser suite> && git push …`.
  Never separate the checks and push with `;` or a pipe.
  A pipeline normally returns the exit status of its last command.
  For example, `npm test | tail` can succeed even when tests fail.
- Inspect changed pages in the browser.
  Finish visual fixes before the run starts.
- Push only finished work.
  The owner may merge the pull request within minutes.
  After the merge, use the next branch for any remaining work.
- If a label, hint, or message changes, search the tests with `git grep -n '<old words>' -- tests`.
- For workflow changes, run `actionlint .github/workflows/pages.yml` before the push.

## Git and GitHub

- Never force-push or rewrite the default branch.
  Never remove a tag or remote branch.
  For an exception, the owner must name the exact action.
  Explain the consequence and ask once for confirmation before you act.
  “Squash and push” applies only to the session branch.
  If a request could mean a history rewrite, ask the owner what they mean.
- The owner's “rebase” or “squash” authorizes a push with a lease only to the session branch.
  Commit every edit before the push.
- Read the pull request state in the same command as each write to it, including a push.
  After a merge, do not push to that branch.
  In the description, change only the State line and the results of the deployment check.
  Use a new branch and pull request for new work.
- When the owner requests a tag, use a commit already on the default branch.
  Choose the next version after the newest tag in `git ls-remote --tags origin`.
  Create an annotated tag with a one-line message.

## Subagents

The main session designs the change and makes decisions.
It may delegate implementation to subagents.
For a large change, document the design and rules in one file for all subagents to read.
The main session writes shared definitions, such as the types in `web/src/model.ts`.

- Subagents that edit different files work in parallel in separate worktrees.
  Rebase their changes onto one another.
  For changes to the same large files, work sequentially.
  End each part with its checks and a `wip:` commit.
- The last subagent to change code runs the full check once.
  Other subagents run the tests closest to their changes.
- When instructions change, make sure the active subagent receives the update.
  If the tool cannot update a running task, stop it before you resume work.
  This prevents two agents from editing the same worktree.
- Wait for test results through the tool's completion mechanism.
  After each subagent reports, check for background tasks it started.
  Stop any remaining tasks before the final report.
- Check each subagent's work yourself with the tests and the built site.

## Ending a turn

End each report with the completed work and remaining tasks.
Never end with an offer or question about continuing.

While subagents or tests run, continue independent work.
Wait for the remaining results before you end the turn.
