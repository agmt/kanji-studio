# Plan: a web app for writing, reading and recognising kanji

Learners practise writing kanji stroke by stroke, reading them and recognising them.
They also learn how smaller parts form each kanji.
The app runs primarily in web browsers on desktops, phones and tablets.
On a phone or tablet, learners can write with a finger or stylus.

The first target is the 2,136 jōyō kanji, the official list for everyday use.
The interface uses English.
The [data survey](data-sources.md) lists the free sources, the data we measured and the licences.
Its "Terms" section explains the Japanese words in this plan.
The plan explains other terms where they first appear.

## How to read this plan

The [constitution](constitution.md) records the owner’s product decisions.
The [practice guide](practice.md) describes the current app.
This plan covers the full design.

Each section of chapter 1 starts with the current features.
The rest of each section describes our plans.
Later chapters distinguish the files and libraries we use today from those we plan to use.

## Contents

1. [What the learner sees](#1-what-the-learner-sees)
2. [What the app needs](#2-what-the-app-needs)
3. [Architecture](#3-architecture)
4. [The data pipeline](#4-the-data-pipeline)
5. [The hard parts](#5-the-hard-parts)
6. [Milestones](#6-milestones)
7. [Testing](#7-testing)
8. [Risks](#8-risks)
9. [Decisions for the owner](#9-decisions-for-the-owner)
10. [Repository layout](#10-repository-layout)

## 1. What the learner sees

### 1.1 The kanji page

Each kanji has a page.
It shows the meanings in the learner's language and the on'yomi and kun'yomi in kana.
The page also shows the school grade, stroke count, stroke diagram, components and example words.

We plan to add stroke animation, romaji, JLPT level, frequency, audio and example sentences.
The page will also show other kanji that share a part.
Here is the proposed page for 電.

```
電  electricity                                 grade 2 · 13 strokes
on'yomi デン den · kun'yomi none

┌────────────┐   Parts
│ the kanji, │   電
│ its parts  │   ├─ 雨  rain · the radical · top · strokes 1–8
│ coloured   │   └─ sound part, a form of 申 · bottom · strokes 9–13
│            │      ├─ 日  sun · strokes 9–12
│ ▶  ⏭  1×   │      └─ ㇟  one bending, hooked stroke · stroke 13
└────────────┘

Words          電話 でんわ telephone call · 乾電池 かんでんち dry cell battery
Also with 雨   雪 雲 雷 需 震 霊 霜 霧 露 零 雰 曇 漏 儒
```

- The animation shows the stroke order on a large kanji.
  The learner can play it, step through individual strokes, change the speed and show stroke numbers.
- The page shows meanings, on'yomi in katakana and kun'yomi in hiragana.
  Learners can request romaji.
  The page lists the school grade, JLPT level, frequency and stroke count.
- A tree shows the parts (section 1.2).
- Example words include readings, meanings and audio where Kanji alive has a recording.
  Sentences illustrate usage.
- Each part has a list of other kanji that contain it.

### 1.2 Breaking a kanji into parts

Breaking a kanji into parts is central to the app.
The kanji page lists the parts, their stroke ranges and their positions.
It marks the radical.
When the learner selects a part, the page colours its strokes and shows its dictionary meanings, readings and example words.

We plan to show the parts as a tree and link each kanji in the tree to its page.
KanjiVG supplies the stroke order and the following tree for 電 ("electricity").
The tree shows which strokes belong to each part.

```
電  13 strokes
├─ 雨  top, the radical, strokes 1–8
│     (as a crown it takes the shape ⻗, called あめかんむり amekanmuri, "rain crown")
└─ bottom, marked as the sound part: a form of 申, strokes 9–13
   ├─ 日  strokes 9–12
   └─ ㇟  stroke 13: down, bending right, ending in a hook
```

- When the learner taps a part, the page colours its strokes on the large kanji.
  It shows the part's name, meaning and every kanji that contains it.
  For example, 16 jōyō kanji contain 雨.
  They are 雨 雪 雲 雷 電 需 震 霊 霜 霧 露 零 雰 曇 漏 儒.
- If the part is itself a kanji, such as 雨 or 日, the tree links to its page.
  That page shows the parts of that kanji.
- The tree marks the sound part (the "phonetic component").
  Many kanji with the same sound part share a reading.
  KanjiVG marks one in 1,293 of the 2,136 jōyō kanji.
- The page shows the Japanese names that teachers use for the positions.
  Examples include かんむり (kanmuri, "crown", on top), へん (hen, on the left) and つくり (tsukuri, on the right).

The planned **Search by parts** feature uses KRADFILE, a list of the visible elements in each kanji.
The learner chooses elements from a palette.
The search shows only kanji that contain all the selected elements.
Selecting 雨 gives the 16 jōyō kanji above.
Adding 田 leaves 雷 and 電.

### 1.3 Writing practice

The learner writes from memory on a square with a mouse, a finger or a stylus.
The clue gives the meaning, the readings or both.
The app checks each stroke when the pen lifts.
It redraws a correct stroke in the model shape and explains what to correct after a mistake.

**Show next stroke** draws the next stroke on request, and **Show answer** draws the rest of the kanji.
In **Settings**, the learner can set separate minimum percentages for placement and shape.
The [writing score](practice.md#stroke-scores) includes retries.
The proposed scheduler in section 5.4 would also use the number of mistakes.

We plan three levels of help.

- *Trace* shows a faint outline of the whole kanji beneath the writing surface.
- *Hint* shows nothing before a mistake.
  After a mistake, it shows where the next stroke starts.
- *From memory* gives only the meaning and the reading.

The app checks the stroke, its order and its direction.
The shape and position must be close to the model.
Examples of feedback include "drawn backwards", "this is stroke 13:
stroke 9 comes first" and "too short".
After three misses, the planned animation will show the expected stroke.

Later, the app will use the pen's speed at the end of a stroke to assess three endings.
Japanese teachers check for とめ (tome, a firm stop), はね (hane, a flick) and はらい (harai, a tapering sweep).

### 1.4 Reading practice

For a single kanji, the learner can choose from up to four readings of the [selected type](practice.md#reading-practice).
The learner can also type a reading in hiragana or katakana.
We plan to add romaji input and word readings.

- For a single kanji, the learner will also be able to type romaji on a Latin keyboard.
  The WanaKana library will convert the letters to kana as the learner types.
  The learner can then use the app without a Japanese keyboard.
- For a word, the learner will type its reading (電話 → でんわ).
  This exercise teaches on'yomi and kun'yomi in context.
  In 電話 and 停電, 電 has the reading でん.
  The reading of 雨 changes from あめ alone to う in 雨天.

Two other exercises use the same material.
In recognition practice, the learner gives the meaning of a kanji.
In writing practice, the learner writes the kanji from a meaning and a reading (section 1.3).

### 1.5 Recognising

Recognition practice shows a kanji or compound.
The learner chooses its meaning in their preferred language.

We plan two more types of exercise.

- **Recognising kanji by sight.**
  Quick quizzes ask questions such as "Which of these is 電?"
  Learners distinguish similar kanji (未 and 末, 土 and 士) and find a kanji in a sentence.
- **Recognising handwriting ("draw to find").**
  The learner draws an unfamiliar kanji in any stroke order.
  The app lists likely matches, each with a link to its page.
  Section 5.2 describes the method.

### 1.6 Reviews

A session draws up to ten cards from a [study list](practice.md#study-lists).
The learner chooses a school year, an estimated JLPT level, a custom list, **Repetition** or **All**.
The **Progress** page shows the number of cards reviewed, first-try accuracy, study days and review history.

We plan to use a spaced repetition system (SRS).
It presents each item just before the learner would forget it.
Each time the learner remembers the item, the interval between reviews grows.

- Each kanji provides up to three cards for meaning, reading and writing.
  FSRS, an open SRS algorithm, schedules each card separately.
  We plan to use its TypeScript implementation, ts-fsrs.
- Each day, the learner reviews the cards due and chooses how many new kanji to study.
- The learner can study new kanji by school grade, JLPT level, frequency or *parts first*.
  With *parts first*, the learner studies the parts of a kanji before the whole kanji.
  Of the 866 parts in the jōyō kanji, 491 are themselves jōyō kanji.
- **Progress** will show kanji learned per skill, a calendar of review days and the weakest kanji.

### 1.7 Offline and on phones

The app stores progress on the device in IndexedDB, the browser's built-in database.
The learner can export progress as a JSON file.
The page stays still while the learner writes on the square.

We plan a Progressive Web App (PWA) that learners can install on a phone or computer and use offline.

- The offline cache can hold all the kanji data.
  The estimate covers strokes, parts trees, meanings, readings and ten words for each of the 2,136 jōyō kanji.
  One compressed file takes 1.2 MB.
  Separate files take 1.7 MB in total, about 800 bytes per kanji.
- The writing square fills the width of a phone screen.
  The page does not scroll while the learner writes.
- The learner will be able to restore progress from a saved file.
  Accounts and synchronisation between devices come later (milestone M5).

## 2. What the app needs

| Need | What | Notes |
|---|---|---|
| Data | We use KanjiVG, KANJIDIC2 and JMdict (through jmdict-simplified), Wikipedia's kanji lists, Kaikki’s Wiktionary extracts, frequency lists and JLPT lists. We plan to add KRADFILE, RADKFILE, Kanji alive and Tatoeba. | All sources are free. The [attribution record](attribution.md) lists the versions and licences of sources in use. The [data survey](data-sources.md) describes each source we measured. |
| Libraries | We use React, TypeScript, Vite, idb (IndexedDB), lucide-react and Playwright for browser tests. We plan to add vite-plugin-pwa, ts-fsrs, WanaKana and, for milestone M6, ONNX Runtime Web. | `tools/prepare-assets.ts` collects the licences of installed production dependencies in `THIRD_PARTY_NOTICES.txt`. |
| Our own code | The data pipeline, kanji page, parts tree, stroke checker, handwriting recogniser and review screens | Section 5 covers the difficulties with the stroke checker and recogniser. |
| Content work | Name and define the 375 parts outside the jōyō set. Add examples for the 371 jōyō kanji with fewer than three common words. Cover the 9 jōyō kanji with two accepted shapes. Document known alternative stroke orders. | A Japanese teacher or native speaker should review all this work. The [survey](data-sources.md) gives the counts. |
| Skills | Front-end development (TypeScript, SVG and pointer input) and some geometry | M6 needs machine learning. Writers need to know how to teach kanji. |
| Infrastructure | A Git repository with CI and static hosting over HTTPS | Offline mode requires HTTPS. Only accounts (M5) need a server and database. |
| Credits and updates | The **Data sources** page, downloadable credits and a planned regular update of dictionary pins | [Redistribution review](attribution.md#redistribution-review) |

## 3. Architecture

```
pinned sources              tools/build-data.ts, at build time   static files              the browser
KanjiVG                     fetch, read, merge,                  index.json, words.json    the app
jmdict-simplified    ──►    add our own data (content/),     ──► kanji/96fb.json, …    ──► progress in IndexedDB
JLPT and frequency lists    check, write                         batches/<hash>.json       (later: offline use, a sync server)
```

- **Static files.**
  The content changes only when the build regenerates the data.
  Any static host or content delivery network can serve the files.
  The browser can cache the files for offline use.
  Only accounts need a server program (M5).
- **React, TypeScript and Vite.**
  The builder and the React app share the study types in `web/src/model.ts`.
  Vite packages the app for static hosting.
  We plan to use vite-plugin-pwa for the offline cache.
- **SVG for the kanji and for the pen.**
  KanjiVG already uses SVG.
  To highlight a part, the app colours its strokes.
  The planned animation uses the CSS property `stroke-dashoffset` to reveal each stroke's path.
  In `web/src/WritingPad.tsx`, the learner's trace uses the same SVG and KanjiVG coordinates.
  The input, model strokes and review share one grid.
- **Our own stroke checker on KanjiVG.**
  Hanzi Writer (MIT licence) supports stroke animations and writing quizzes.
  It uses Chinese data and needs a filled outline for each stroke.
  KanjiVG gives the centre line of each stroke.
  We could convert these paths, but using them directly keeps one source for strokes and parts.
  It also lets hints refer to parts and stroke types.
  Section 5.1 describes the checker in `web/src/strokes.ts`.
- **Data preparation in Node.js.**
  `tools/build-data.ts` and `tools/survey-sources.ts` use the same readers in `tools/sources.ts`.
  We plan to use a JSON Schema to define the data the app expects.
  The build would generate TypeScript types from the schema and fail if a data change breaks the app.
- **Progress as a log of reviews.**
  The app appends each review to a log in IndexedDB.
  It calculates the state of every card from this log.
  Later, two devices could synchronise by merging their logs.

Each release includes one set of data files.

- `index.json` holds the data for lists and search.
  Each entry includes the character, meanings, readings, stroke count, grade, JLPT level and frequency.
- `kanji/<code point>.json` holds the stroke paths, parts and their stroke ranges, dictionary entries for the parts and example words.
  For example, `kanji/96fb.json` contains the details for 電.
  We plan to add stroke types and sentences.
- `batches/<hash>.json` groups the same details for kanji that a study deck is likely to need together.
  The batch size comes from `DETAILS_PER_BATCH` in `tools/build-data.ts`.
- `words.json` holds two-kanji words for compound recognition.
- `ATTRIBUTION.md` links the credits to `wikipedia-kanji.tsv` and `wiktionary-headwords.tsv`, plus `word_meaning_corrections.json` when corrections apply.

We plan to add `parts.json` with each part's name, meaning, positions and the kanji that contain it.
We also plan to include a `LICENSE` file (CC BY-SA 4.0) beside the data.

## 4. The data pipeline

The current pipeline in `tools/build-data.ts` builds the files listed in section 3.

1. The builder checks the pinned downloads.
   It reads the [reviewed extracts](attribution.md) from Git.
2. The `characters` function combines readings, meanings, levels and stroke drawings.
   It checks the study set, Wikipedia coverage, English meanings and readings.
   It compares each KanjiVG stroke count with the accepted counts in KANJIDIC2.
3. The `wordsFor` function selects example words and compounds according to [decision 1.3](decisions/01-study-and-data.md).
   The build checks local corrections against the imported wording and requires examples for each study kanji.
4. The builder writes the study files and credits.
   The [build guide](../.agents/build.md#moving-a-pinned-source) lists the checks for release names.

We plan to add Kanji alive data, reviewed names for unnamed parts, alternative shapes and alternative stroke orders.
We also plan to check for missing names and credits.
The [monthly source check](../.agents/build.md#moving-a-pinned-source) flags changed releases for review.

## 5. The hard parts

### 5.1 Checking a written stroke

The browser sends pointer events as the learner writes.
The app scales the points to KanjiVG's 109 × 109 grid.
In `web/src/WritingPad.tsx`, `referencePoints` samples the KanjiVG curve to make a set of points for the model stroke.
The checker is `gradeStroke` in `web/src/strokes.ts`.

1. The checker resamples each stroke at `SAMPLES` evenly spaced points.
   This removes the effect of writing speed.
2. It rejects a trace that differs greatly in length from the model or runs backwards.
   It measures how far the start of the trace lies from the start of the model stroke.
   It repeats the measurement for the two ends.
   The larger distance determines the placement score.
3. It compares the shapes independently of position and size.
   The `assessPath` function measures the root mean square distance between matching points.
   It also measures how their separation changes over short segments.
   The second measure catches missing hooks and bends.
4. The checker compares the trace with the other strokes of the kanji.
   If another stroke fits clearly better, the checker reports that stroke.
   It makes this comparison before it rejects a trace that differs greatly in length from the model or runs backwards.
   Another stroke can be much shorter or longer than the model stroke, and a line across the model stroke can look backwards.
   So any other stroke that fits such a line is the better fit.
5. A stroke passes when its placement and shape scores each reach the learner’s minimum.
   See the [writing controls](practice.md#stroke-scores).

[Decision 1.7](decisions/01-study-and-data.md) gives the initial thresholds.
We plan to adjust them using strokes from testers.

### 5.2 Recognising handwriting ("draw to find")

**Version 1 (milestone M4)** will match the drawing against the model strokes in any order.

1. Keep the kanji whose stroke count is within two of the drawing's.
2. Calculate distances between drawn and model strokes using the method in section 5.1.
   Use the Hungarian method to find the pairing with the smallest total distance.
   Add a penalty for each unpaired stroke.
3. Show the ten best matches.

A Web Worker runs the search in a background thread so that drawing stays smooth.
Version 1 must beat KanjiCanvas, an existing JavaScript recogniser.

**Version 2 (milestone M6)** would use a small convolutional neural network.
It treats the drawing as an image and also uses stroke features.
To generate training examples from KanjiVG, we randomly bend, thicken, shift and skew each stroke.
If the ETL9B licence permits, we will also train the network on scans of real handwriting from that collection.

The network runs in the browser through ONNX Runtime Web.
For testing, we use drawings from writers outside the training set.
We measure how often the correct kanji comes first and how often it appears among the first ten.

### 5.3 The "parts first" order

Each kanji and its component kanji form part of a graph.
A sort places each part before the kanji that contains it.
Frequency or school grade breaks ties.

In KanjiVG's data, 1,957 jōyō kanji contain another jōyō kanji.
The longest chain has five steps (騎 ← 奇 ← 可 ← 丁 ← 一).

The sort requires a graph without cycles.
The current data has none, but stroke counts alone cannot guarantee this.
A part can take a shorter form.
For example, 島 (10 strokes) contains 鳥 (11 strokes) without its four bottom dots.
The planned build step checks the graph for cycles.

### 5.4 Scheduling the reviews

The proposed scheduler uses ts-fsrs with four ratings.
They are Again, Hard, Good and Easy.
A correct quiz answer earns Good.
A wrong answer earns Again.

For writing, the rating depends on the number of mistakes.

- No mistakes earn Good.
- One or two mistakes earn Hard.
- More than two mistakes earn Again.

The algorithm starts with its default parameters.
Later, we plan to fit them to each learner's history.

## 6. Milestones

| Milestone | What it delivers | Done when |
|---|---|---|
| M0 Data | the pipeline, the built data for the 2,136 jōyō kanji, its checks in CI, the credits file | the build makes the data and every check passes |
| M1 Browse | the kanji list and search, the kanji page, stroke animation, the parts tree with coloured parts, the kanji sharing a part, search by parts | every jōyō kanji opens with its strokes and its parts |
| M2 Write | writing practice with its three levels of help and the stroke checker | the checker rejects fewer than 5% of correct strokes from testers using a phone, tablet with stylus or mouse |
| M3 Review | reading and meaning quizzes, reviews scheduled by FSRS, the progress page, offline use, saving progress to a file | a week of daily reviews runs offline on a phone |
| M4 Find | draw to find, version 1 | the right kanji is among the first ten for 95% of the test drawings |
| M5 Sync, optional | accounts and syncing progress between devices | two devices reviewing offline merge their progress without losing a review |
| M6 Recognition, optional | draw to find, version 2 | it beats version 1 on the same test drawings |

The 5% and 95% targets are proposals.
We need the first testers' strokes before we can decide whether to adopt these targets.

## 7. Testing

- **Unit tests.**
  Run `npm test` for `tools/*.test.ts`, including the checker tests in `tools/strokes.test.ts`.
  The checker must accept model strokes with variations typical of handwriting.
  It must report reversed strokes as backwards.
  It must reject a stroke that matches another stroke better.
  Future tests will cover recogniser scores and the mapping from answers to review ratings.
- **Data checks.**
  Every build runs the checks in section 4.
- **End-to-end tests.**
  In `tests/study.spec.ts`, Playwright opens a kanji page in a real browser.
  It sends pointer events along the model strokes and checks that the app accepts the kanji.
  It also checks that the app rejects a backwards stroke.
  The tests cover answers in each practice mode, a page reload and a progress export.
  Future tests will play the animation and check that the app still works after an offline reload.
- **Real devices.**
  Before each release, test Safari on an iPhone and Chrome on Android.
  Also test an iPad with a stylus and a desktop browser.

## 8. Risks

| Risk | Possible effect | Current or proposed response |
|---|---|---|
| The stroke checker is too strict or too lenient | Learners stop practising or learn incorrect strokes. | Offer levels of strictness. Adjust thresholds using strokes from testers. Add a "this was right" button to record the case. |
| Errors in the source data or kanji with two accepted shapes | The checker rejects correct writing. | Keep alternatives and corrections in `content/`. Check the data during the build. Add a "report a problem" button. |
| 375 parts without a usable name | Learners see the shapes without names. | Name the most frequent parts first in M1. For example, 丿 appears in 510 jōyō kanji, 亠 in 190 and 亻 in 185. |
| Few example words for some kanji | Some kanji have few common words, as the [survey](data-sources.md#jmdict-words) shows. | Rank less common words by frequency. Include sentences. |
| Licence obligations | The project breaches a licence. | Publish the data under CC BY-SA 4.0 with credits. Include the **Data sources** page and the monthly source check. |
| Poor handwriting recognition | The learner cannot find kanji from messy handwriting. | Compare version 1 with KanjiCanvas. Train version 2 on more varied handwriting. |
| Writing on phones | The page scrolls or a resting palm draws a stroke. | The writing square uses the CSS property `touch-action: none`. We plan to ignore finger touches while the learner uses a stylus. |

## 9. Decisions for the owner

1. **Additional languages.**
   The app offers the 17 Wikipedia meaning languages in an English interface.
   For each additional language, check coverage and redistribution terms for both kanji meanings and vocabulary.
   The [attribution record](attribution.md) lists the sources in the current build.
2. **Free, paid, or open source.**
   This choice determines the code's licence and whether we can use ETL9B scans.
   The ETL9B terms do not say whether they permit commercial use.
   The data licence remains CC BY-SA in all cases.
   Nothing before M6 depends on this choice.
3. **Accounts after release.**
   The constitution specifies browser-local progress and unencrypted JSON export.
   Any future account feature must preserve both.
4. **What comes after the jōyō kanji.**
   Once the jōyō set works, the app could add the jinmeiyō kanji.
   KanjiVG covers 774 of the 863.
5. **The app's name and its web address.**

## 10. Repository layout

```
README.md, AGENTS.md
.agents/       the guides for working sessions
docs/          the constitution, this plan, the decision register, data-sources.md, attribution.md
web/           the app: its React and TypeScript sources, styles and bundled assets
tools/         the data build (build-data.ts), the importers, the source survey, and their tests
content/       our own data, reviewed by hand: the extract of Wikipedia meanings and any local corrections to Wiktionary word meanings;
               planned: names of parts, alternative shapes and stroke orders
tests/         the browser suite
recognizer/    planned for M6: training of the neural recogniser
```

`tools/build-data.ts` writes the data to `build/data/`.
Git ignores this directory.
CI publishes the data with the app.
