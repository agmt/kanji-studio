# Kanji Studio

Practice reading and writing all 2,136 jōyō kanji in your browser.
The writing pad checks each stroke and tells you what to correct.

- **Meanings.**
  Choose from [17 languages](docs/practice.md#languages-and-fonts).
  The app uses English for missing translations.
- **Progress.**
  Your browser saves each answer locally.
  You can [export a copy](docs/practice.md#save-your-progress) as JSON.

## Build and run

Use Node.js 22.12+ and npm.
Start in the project root.
The first run downloads the dictionaries.

```sh
npm ci
npm run dev
```

Open the **Local** URL that Vite prints.
To check the dictionary, add `#/kanji/山` to that URL.
The English entry shows **山** (mountain) and the reading **やま**.

| Task | Command |
| --- | --- |
| Build the site in `dist/` | `npm run build` |
| Build and preview the site | `npm run build && npm run preview` |
| Build only the study data in `build/data/` | `npm run build:data` |
| Upgrade on the default branch | `git pull --ff-only && npm ci && npm run build` |

## Update dictionaries

Normal builds use the versions in Git.
Run this command to refresh JMdict, KANJIDIC2, KanjiVG and the extracts from Wikipedia and Wiktionary.

```sh
npm run update:dictionaries
```

[Review the changes](.agents/build.md#moving-a-pinned-source) with `git diff` before you commit them.

[Practice guide](docs/practice.md) · [Tests](.agents/testing.md) · [GitHub Pages](.agents/build.md#github-actions-and-pages) · [Data credits and licences](docs/attribution.md)
