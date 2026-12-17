# Things that bite

Read the relevant section before you start.
When you find a new pitfall, add it and the steps to avoid it in the same pull request.

## The development host and the published site

- Playwright can fail at `browserType.launch` with "error while loading shared libraries".
  Check which library Chromium reports as missing, such as `libasound.so.2`.
  Run the browser suite in the pipeline's image as the [test guide](testing.md#the-browser-suite-in-the-pipelines-image) describes.
- By default, Knip runs `vite.config.ts`, which reads `.cache/study-data.stamp`.
  A previous build can hide this dependency.
  Keep `vite.config.ts` in `entry` and the `vite.config` list empty in `knip.jsonc`.
  Test `npm run deadcode` in a fresh worktree after `npm ci` and before the first build.
- In a linked worktree, the `.git` file points to the main checkout.
  A container that mounts only the worktree cannot read that Git metadata.
  `npm run check:markdown` and commands that need the repository fail with exit status 128.
  Run `npm test` on the host.
  Run only the browser suite in the container.
- A redirect to sign-in does not show whether the live site works.
  Use the deployment URL from the latest successful **Deploy GitHub Pages** job.
  Report any access limit.
- If the page is blank after a push, check the browser's Network panel for a 404 on `/web/src/main.tsx`.
  Branch publishing can serve the source `index.html` before or after the **Kanji Studio** workflow publishes `dist/`.
  Both deployments can report success.
  Run `gh api 'repos/{owner}/{repo}/pages' --jq .build_type` from the repository.
  If it prints `legacy`, [switch the source to GitHub Actions and publish the tested build](build.md#publish-the-site).
- A tab that stays open during a deployment keeps the older app until you reload it.
  The browser can still use a cached file after a reload.
  Follow [Build and review](build.md) to compare the published build with the open tab.

## Browser tests

- The writing pad in practice ends below Playwright's default viewport of 1280 × 720 pixels.
  A mouse stroke that starts below the viewport never reaches the pad.
  The pad then keeps the message of the previous stroke, so a test that checks only "Try that stroke again" passes without the stroke.
  Call `scrollIntoViewIfNeeded()` on the pad before each stroke.
  Check the message that belongs to the expected verdict.

## Git and GitHub

- A repository-wide rename with `sed` can change the owner's quoted words and identifiers in tests of older settings.
  For example, `tests/study.spec.ts` uses saved settings from earlier builds.
  Restore the original quotes and identifiers by hand.
  Before you commit, use `git grep -n` to find the old word.
- After you remove, move, or rename a file, search the documents for the old path.
  Run `git grep -n '<old file name>' -- README.md AGENTS.md docs .agents` before the commit.
  Pay particular attention to the Where cells in `docs/decisions/`.
  No test checks those paths.
- A pipe into `tail` normally returns the exit status of `tail`.
  An `&&` chain can therefore continue after a Git command fails.
  Run each Git command without a pipe.
  Check its exit status before you continue.
- After a push, allow time for GitHub to recalculate conflicts.
  Read `gh pr view <number> --json mergeable` again before you rebase.
- If the target branch changes, preview conflicts before you rebase.
  `git merge-tree --write-tree origin/HEAD origin/<branch>` prints the merged tree's ID or the conflicts.
  Even if Git finds no conflicts, changes to the same files on both branches can cause test failures.
- All worktrees and sessions share the stash list.
  Name each entry with `git stash push -m <branch> …`.
  Identify the entry by name before you pop or drop it.
  Do not rely on its position.
- Before you open a pull request, run `gh pr list --head <branch>`.
  If the branch already has an open pull request, update that one.

## Markdown

- A blank line between table rows ends the table.
  The rows that follow appear as one paragraph.
  If a row has more cells than the header, the renderer drops the extra cells.
  In the Markdown preview on GitHub, count the rows in each table.
- After a full stop, `tools/format-markdown-lines.ts` looks for a capital letter, digit, or mark.
  Only then does it start a new line.
  Avoid a lowercase name such as jmdict-simplified at the start of a sentence.
  Otherwise, the sentence stays on the previous line.
- The formatter ends a line after a colon or semicolon followed by a space, even inside brackets.
  To continue on the same line, use a comma or “which is” where appropriate.
- The formatter treats words in `ABBREVIATIONS` as abbreviations.
  Avoid a listed abbreviation at the end of a sentence.
- Older branches can conflict on every edited paragraph after a change to one clause per line.
  On the old base, squash the branch into one commit.
  Run `npm run format:markdown`.
  Amend that commit with the result before you rebase.
