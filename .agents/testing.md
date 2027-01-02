# Writing and running tests

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

`npm test` runs the stroke grading and Node.js tool tests.
It also verifies TypeScript types and Markdown line breaks.
The browser suite builds the production site and starts a preview server on port 4175.
It covers practice, settings, saved progress, JSON export, and mobile navigation.

If `dist/` already contains the current build, you can repeat a single test.
Pass part of its name to Playwright.

```sh
KANJI_TEST_BUILT_SITE=1 npm run test:e2e -- --grep "French compounds"
```

## Optional code checks

Run these commands from the project root after `npm ci`.
They report possible problems without blocking a build.

| Command | What to review |
| --- | --- |
| `npm run deadcode` | Knip lists unused files, exports and dependencies. Check manual commands in the guides before removing a file. List their entry points in `knip.jsonc`. |
| `npm run duplicates` | jscpd lists repeated blocks in the tools, app modules, components and styles. `.jscpd.json` sets the shortest block it reports. |
| `npm run react-doctor` | React Doctor lists React warnings by file and line. Use npm 11.10 or later so `npx` excludes releases less than seven days old. |

The duplicate check skips tests so that repeated fixtures do not hide repeated logic.
Review each finding in the source.
Explain each exclusion and keep it as narrow as possible.

## The browser suite in the pipeline's image

The **Verify site** job runs the browser suite in the Playwright image for Ubuntu 26.04.
The image tag uses the `@playwright/test` version from `package-lock.json` and the suffix `-resolute`.

If the host lacks Chromium's system libraries, build the site on the host.
Run the browser tests in the same image with Docker.

```sh
npm run build
npm run test:e2e:image                              # the whole suite
npm run test:e2e:image -- --grep "French compounds" # one case
```

`test:e2e:image` selects the image for the installed version of `@playwright/test`.
It uses the existing site in `dist/` without a build.
It mounts the checkout at its original path and runs as the host user.
This keeps ownership of `test-results/` with that user.

In `tests/pages.spec.ts`, the browser opens the production build under the GitHub project path.
The test covers the kanji entry and writing pad.
Another test checks that a pull request preview keeps its own progress.
It compares local **Data sources** downloads with the files in the build.

## Where a test goes

- Put stroke geometry and scoring cases in `tools/strokes.test.ts`.
  For each changed boundary, test a trace on each side.
  Retain coverage of stroke direction and order.
- Put tests for a repository tool in `tools/<tool>.test.ts` with `node:test`.
  Run them with `npm run test:tools`.
  Use temporary substitutes for the network and download cache.
  Call the same function as the build.
- Put study interactions in `tests/study.spec.ts` and project subdirectory tests in `tests/pages.spec.ts`.
  Use the same route and controls as a learner.
  Prefer accessible roles and labels.
  Assert the observable result, such as the reading on a card, an accepted stroke, or an exported review.
- Keep tests independent of earlier runs.
  For a particular kanji, choose a deterministic deck and a real dictionary entry.
  For writing interactions, send pointer events to the real SVG pad.
  Exercise the bundled stroke checker.
- If practice and the library share a component, test its detailed behavior once.
  Verify that the component appears at each other entry point.
  Keep existing regression assertions when you extend a scenario.
- For a saved setting, start with a profile from before the change.
  Verify the default.
  Change the setting.
  Reload the page.
  Inspect the plain JSON export.
- For a layout change, test a phone viewport and the affected interactive controls.
- Never weaken a test.
  Preserve existing score boundaries, expected answers, and layout limits.
  If a request requires a different expectation, show the old and new results in the task's record.
  Update the test with the change.
- Record the command, result, and preview in the [task's record](../AGENTS.md#every-task-has-one-record-on-the-board).
  If a test fails, reproduce the failure.
  Fix its cause before the push.
