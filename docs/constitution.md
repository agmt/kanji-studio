# Kanji app constitution

These are the owner's product requirements.
Future changes to practice, storage, and content must preserve them.

## Progress belongs to the learner

The app runs in the web browser.
The browser stores the learner's progress across visits.
The learner can export that progress as plain, unencrypted JSON and read it with a text editor.

## Three ways to practice

1. In **Recognition**, show a kanji or a word that contains several kanji.
   Ask the learner to recognize its meaning in their main language.
2. In **Reading**, show a kanji.
   Let the learner practise kun’yomi (native Japanese readings) or on’yomi (readings of Chinese origin).
   Use kun’yomi by default.
   The learner can select or type any reading of the chosen type in the entry.
3. In **Writing**, offer the meaning in the learner's language, the Japanese reading, or both as clues.
   The learner chooses the clues and draws the kanji in the correct stroke order.

Offer meanings in all 17 languages of the Wikipedia kanji list, including Russian.
Use the learner's language when a translation exists.
Otherwise, show the English meaning.

In **Writing**, let the learner adjust start and end placement independently of stroke shape.
Use percentage thresholds to decide whether to accept a stroke.
The default thresholds allow more variation in endpoint placement than in shape.
Show drawing quality from 0% to 100%.
Use drawing quality to calculate writing knowledge for each kanji.
If a line fits another stroke of the kanji, tell the learner so, even when the line runs against the expected stroke or differs greatly from it in length.
Show placement and shape scores only for a stroke that the app scored, not for a stroke in the wrong order or direction.

The left menu links directly to **Recognition**, **Reading**, and **Writing**.
Each mode has its own icon.

All three modes offer JLPT levels, school years, custom lists, **Repetition**, and **All**.
**Repetition** includes prompts the learner solved at least once.
It puts the weakest prompts first.
**All** includes prompts with recognition accuracy below 70% and orders them by popularity.

Learners can choose the meaning language and the script at the top of each study page.
When the learner changes the language, redraw the page and keep the session, the answers, and the drawn strokes (the owner said “just redraw current page, keep everything (progress, drawn parts etc)”).
The choices include normal type and tenshotai (seal script).
Use the stylesheet as the single source for seal font coverage.
Publish the font credits and licences together.
Use Google Fonts for Minchō.
Request external fonts only when the learner chooses a non-standard script.

## Review and reference

Name the preferences page **Settings**.
In **Writing**, **Show next stroke** draws the next stroke with an animation.
**Show answer** draws the remaining strokes very quickly in the correct order and ends the card (the owner chose the name and “The card ends”).
After the last correct stroke, **Writing** keeps the prompt and completed drawing in place.
The learner selects **Next** or **Finish session** on the writing pad.

All three practice modes show the full kanji page after an answer.
During review, the learner can split a kanji into its parts.
If the data identifies a radical, the learner can inspect it.

Each kanji has its own page and URL.
The page shows meanings, readings, and examples of usage.
When a learner selects a component, show its readings, meanings, and example words where the dictionaries provide them.

## Implementation and project memory

Use React, TypeScript, and HTML for the app, including the writing checker.
Write the project tools in TypeScript, including the data importers and builder.
Run the tools with Node.js.
Use existing free and open knowledge bases for study content.
Keep each source's version, credits, licence, and transformations with the project.
Do not store checksums of downloaded sources.

Exclude Spanish and French word meanings from JMdict.
The licence for these meanings remains unclear.

Handle each meaning language the same way in the importers, the build, the folders, and the app.
Make an exception only when a source has a different structure.
Document the reason at the point of the exception.

Use Kaikki’s Wiktionary extracts for non-English word meanings.
Store them in one file per meaning language.
Keep the meanings of every kanji spelling, even if several JMdict entries share it (the owner said “I want all kanjis”).
Import a meaning whatever its length (the owner said “remove limit”).
Skip a text that only says that the definition is missing, but keep surnames and first names (the owner chose “Skip placeholders”).
Match a meaning by spelling and reading where Wiktionary gives the reading.
If Kaikki gives no reading for a spelling that several JMdict entries share, read the original Wiktionary page (the owner chose “Read original pages”).
If the page does not settle the reading, use one reviewed list in the repository that names the source of every row.
First use the definition from the Wiktionary edition in the learner's language.
If that edition has no definition, use a translation from the Japanese Wiktionary.
On a kanji page, show the kanji itself as the first example word if it has a meaning in the learner's language.
Then show four other words (the owner chose “Kanji first, five rows”).
Among these, list examples with definitions in the learner's Wiktionary edition first.
Then list examples with translations only in the Japanese Wiktionary.

Keep word corrections traceable to the source entry and suitable for the owner to submit upstream.
The [external project rule](../AGENTS.md#other-projects-and-dictionary-corrections) governs all AI agents.

Keep owner decisions in this constitution.
Record implementation choices made without the owner in the [decision register](AI_DECISIONS.md).

## Changes enter through review

Keep all project work in Git.
Use the GitHub repository `kanji-studio`.
Keep private history out of the public repository.
Use GitHub Actions to check changes and deploy the site to GitHub Pages.
Publish a preview page on GitHub Pages for each open pull request.
Open one pull request per working session for the owner to review.
Follow the [working conventions](../AGENTS.md) for branches, checks, and handoff.
