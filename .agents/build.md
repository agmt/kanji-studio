# Build and review a change

Run commands from the checkout root.
Follow the [README setup and build instructions](../README.md#build-and-run) for the Node.js version and dependency installation.
The [test guide](testing.md) covers the stroke checker and the browser tests.

`tools/build-data.ts` verifies the pinned source archives.
It generates the character index, individual kanji details, and compound entries.
It reuses downloads in `.cache/sources/`.
If a new input can change the generated data, include it in the build signature.
Verify the result with a fresh build.
If a change can alter the generated data, count the meanings of each language before and after the change, as [Reviewing a build](#reviewing-a-build) describes.
Report both counts for each language and name each decrease (the owner said “do not decrease number of translation s right?”).

`tools/prepare-assets.ts` assembles third-party notices.
It reads the licences of installed production dependencies from the list that `npm ls --omit=dev --all --parseable` returns.
The list includes transitive dependencies.
The script appends the seal font notices.
A missing or empty dependency `LICENSE` stops the build.
Review the notices when dependencies change.

## Source files and downloads

The build downloads files that publishers keep at a fixed URL with fixed content.
These include release assets and files at a specific commit.
Each `SOURCES` entry in `tools/sources.ts` is a URL that contains the version.

The repository keeps project data and reviewed extracts in `content/` or `web/assets/`.

- The project maintains local corrections to Wiktionary word meanings.
- Kaikki can change the download at the same URL, so the repository stores the word meanings.
- Wikipedia uses current templates even for a specific revision, so the repository stores the kanji meanings.
- The project derives the seal stylesheet from the publisher’s specimen.

Keep each import script and its source versions with the project.
Review the diff for each new import.

For single kanji, the build reads the Wikipedia table and revision list in `content/wikipedia/`.
For words, it reads the English JMdict archive and the file for each language in `content/wiktionary/kaikki_word_meanings/`.
If `content/wiktionary/word_meaning_corrections.json` exists, the build applies those corrections.

The build also downloads KANJIDIC2, KanjiVG, the JLPT levels, and the Japanese word frequency list.
The separate survey in `tools/survey-sources.ts` also uses KRADFILE, RADKFILE, and Kanji alive.

The **Verify site** job in [`.github/workflows/pages.yml`](../.github/workflows/pages.yml) installs the packages in `package-lock.json`.
It caches npm downloads and the source files in `.cache/sources/` outside Git.
It uses `tools/sources.ts` for the dictionary cache key.

In `tools/sources.ts`, `readSource` prints the URL and size of each file for the build and survey.
It downloads missing files from the pinned URLs.
The cache path of a file is its URL, so a new version never reuses an old file.

The **Verify site** job generates `build/data/` and saves the tested site from `dist/`.
The [**Publish site** workflow](../.github/workflows/publish.yml) publishes that tested build.
The browser reads the index, words, and character details from Pages as needed.
It loads optional fonts from the providers in the [attribution record](../docs/attribution.md#minchō-display-font).

## Moving a pinned source

Use the [dictionary update command](../README.md#update-dictionaries) to refresh all dictionaries.
The command finds the latest jmdict-simplified and KanjiVG releases and the Kanji alive revision.
It downloads each changed file before it records the new version.
It updates the versions in the credits and on the **Data sources** page.

The importer uses KANJIDIC2 to select the study kanji from Wikipedia.
It uses JMdict to select word spellings from the new Kaikki downloads.
The command builds the study data in a temporary directory.
If a download, import or build fails, the reviewed files stay in place.

The monthly check runs `npm run check:sources`.
It checks only the releases and the Kanji alive revision.
It changes no files.
A new version or a failed request makes the check fail.

Compare coverage with `npx tsx tools/survey-sources.ts` when a release or revision changes.
Update the survey results in the same pull request.
The release test in `tools/sources.test.ts` compares the jmdict-simplified and KanjiVG versions with the pinned releases.
It covers the **Data sources** page and the distributed credits.

| Place | What it holds |
| --- | --- |
| `tools/sources.ts`, `JMDICT_SIMPLIFIED`, `KANJIVG` and `KANJI_ALIVE` | The releases of jmdict-simplified, KanjiVG, and Kanji alive |
| `tools/sources.ts`, `SOURCES` | The pinned addresses for the build and survey |
| `content/wiktionary/kaikki_sources.json` | The Kaikki editions, dump dates and addresses for the word importer |
| `content/wiktionary/main_readings.tsv` | The reviewed reading of the main entry for spellings that several JMdict entries share |
| `content/wiktionary/reviewed_readings.tsv` | The reviewed readings of [meanings that no Wiktionary page settles](../docs/attribution.md#word-dictionaries) |
| `docs/attribution.md` | Each release, link, and licence. The build ships these credits as `ATTRIBUTION.md`. |
| `web/src/main.tsx`, `Sources` | The releases on the **Data sources** page |
| `docs/data-sources.md` | Survey results from `npx tsx tools/survey-sources.ts` |
| `content/wiktionary/word_meaning_corrections.json` | Optional corrections to compare with the [new Wiktionary data](../docs/attribution.md#updating-wiktionary-word-meanings) |

The [attribution record](../docs/attribution.md) gives the source versions and steps to reproduce each import.
The dictionary update leaves the JLPT levels, word frequency list and seal font unchanged.

Review `git diff` before you commit the source versions, tables and credits together.
Review the local corrections.
Compare the Wikipedia counts in `docs/attribution.md` with the new table.
Run `npm test && npm run build`.
In **Settings → Language for meanings**, select a language that changed.
In **Kanji library**, open an affected kanji.
Compare its meaning and example words with the source.

## Reviewing a build

See [GitHub Actions and Pages](#github-actions-and-pages) for pull request previews and the deployed site.

If **Settings** shows fewer languages or meanings than expected, compare the site with its dictionary.

1. Open the URL from the latest successful deployment.
2. Compare **Language for meanings** with the columns in **Data sources → Download kanji meanings (TSV)**.
3. For a coverage count, open `data/index.json` at the site URL.
4. Count entries with a nonempty `meanings` array for the selected language.
5. If the deployed index and the open tab disagree, inspect the index request in the browser’s Network panel.

The `v` query parameter contains the dictionary build signature.
A hard reload retrieves the current app and preserves IndexedDB progress.

## GitHub Actions and Pages

The [Kanji Studio workflow](../.github/workflows/pages.yml) builds the site and runs the tests.
It uses Node.js 24.
The monthly run executes `npm run check:sources` before the tests and build.
Scheduled runs do not publish the site.
After a long period of inactivity, make sure the [schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) is active.

### Preview a pull request

Each open pull request has a public preview at `https://agmt.github.io/kanji-studio/pr-<number>/`.
It shows the newest build that passed all tests.
The preview keeps its own progress in the browser, so a review does not change the progress on the published site.

The **Publish site** workflow starts after each successful **Kanji Studio** run.
It collects the newest saved build of the default branch and of the ten newest open pull requests.
Then it publishes them together, because GitHub Pages replaces the whole site each time.
It ignores pull requests from forks, because anyone can open one.
A preview disappears at the first publication after the pull request closes.
GitHub keeps a saved build for 90 days.

`workflow_run` starts only the version of `publish.yml` on the default branch.
A change to that file takes effect after the merge.

To run a preview without the public address, follow these steps after [setup](../README.md#build-and-run).

1. In **Actions → Kanji Studio**, open the pull request run.
2. Download the `kanji-studio-build` artifact.
3. Extract it to `../kanji-studio-build/` beside the repository.
   This folder must contain `index.html`.
4. From the repository root, run `npm run preview -- --outDir ../kanji-studio-build`.

### Publish the site

In [**Settings → Pages → Build and deployment → Source**](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), select **GitHub Actions**.
After a push to the default branch, the site is published if all tests pass.
To build and publish it again, select the default branch in **Actions → Kanji Studio → Run workflow**.
To publish the saved builds again, select the default branch in **Actions → Publish site → Run workflow**.

Open the URL in the **Deploy GitHub Pages** job of **Publish site**.
For a direct link, add `#/kanji/山` to the site URL.
Reload the entry.
Open **Writing** to see the stroke pad.
