# Study data credits

## Dictionary entries

Kanji readings, school grades and additional character meanings come from KANJIDIC2.
Example words and compound recognition prompts come from JMdict, with their English meanings.
James William Breen and the Electronic Dictionary Research and Development Group (EDRDG) hold copyright in the material covered by the EDRDG licence.
This app selects entries, matches spellings and readings, and reorganizes them into study cards.
[KANJIDIC](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project) · [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project) · [EDRDG licence and contributor credits](https://www.edrdg.org/edrdg/licence.html)

The dictionary JSON is from jmdict-simplified release `3.6.2+20261228215504`.
[Source release](https://github.com/scriptin/jmdict-simplified/releases/tag/3.6.2%2B20261228215504)

## Wikipedia character meanings

The [multilingual TSV](../content/wikipedia/kanji_meanings.tsv) covers the 2,136 jōyō characters.
Each language column contains the available Wikipedia translations in that language.
An empty cell means the pinned source supplied no usable translation for that character.
The app prefers the Wikipedia gloss and retains additional KANJIDIC2 meanings in English, French, Portuguese and Spanish.
Where an entry has no meaning in the selected language, the app displays its English meaning.
The TSV preserves the original gaps.

The counts below cover only the Wikipedia translations in this snapshot.

| Language | Characters per language |
| --- | ---: |
| English, Russian, Ukrainian | 2,136 |
| Arabic, Tatar | 2,135 |
| Spanish | 1,940 |
| Catalan | 1,026 |
| German | 1,019 |
| Hungarian, Indonesian, Malay, Portuguese | 1,006 |
| Italian | 825 |
| Thai | 582 |
| Galician, Macedonian | 440 |
| French | 101 |

The source survey followed the Wikipedia language links for the jōyō list, its main article and the primary-school kanji list.
Some editions list only characters, readings or English definitions.
The French grade list links individual character articles with translated infoboxes.
The importer reads the explicitly labelled modern character and meaning.
It removes reference markers.
If tables overlap, it keeps the first available translation.

Kanji Studio credits the contributors of each Wikipedia edition for their translations.
It distributes all translations under CC BY-SA 4.0.
The downloadable attribution file lists a permanent revision link for every source.
[Source revisions](../content/wikipedia/kanji_list_instructions.json) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

The regular build uses the extract in Git.
It keeps one row for each jōyō kanji in KANJIDIC2.
These are the characters that learners study in the app.
The revision list identifies the article and the exact version to download for each language.
For tables, the list names the character and meaning columns.
For individual French articles, it names the expected kanji.

To reproduce the TSV, run `npm ci`.
Then run `npx tsx tools/import-wikipedia.ts`.

To use the latest versions, run `npx tsx tools/import-wikipedia.ts --latest`.
The importer finds the revision IDs for the current page titles before it extracts meanings.
It records the IDs after all editions pass validation.
Review the instructions and TSV changes together so the published credits identify the source pages.

## Word dictionaries

Wiktionary contributors supply word meanings in the 16 languages besides English under CC BY-SA 4.0.
Kaikki publishes JSON Lines produced by Wiktextract from Wikimedia dumps.
For Japanese entries, nine editions supply definitions in the learner's language.
Translation tables from the Japanese edition can supply words in all 16 languages.

The app first checks the learner's edition for a definition.
If that edition has none, the app uses a translation from the Japanese edition.
If neither edition supplies a meaning, the app uses the English meaning from JMdict.

Several JMdict entries can share a spelling, such as 水 みず and 水 すい.
If Wiktionary gives the reading, the study library adds the meaning to the entry with that spelling and reading.
Otherwise it adds the meaning to one main entry.
To choose the main entry, it prefers an entry in current use, then a common spelling, then a word that can stand alone, then the entry with the most senses.
The reviewed readings in `content/wiktionary/main_readings.tsv` replace that choice where the Wiktionary meanings belong to another entry.
If an edition describes a word several times, such as a noun and a suffix, the library combines the meanings.
If the reading does not fit JMdict, the library uses the meaning only if the word has no other meaning in that edition.
It never uses a name with such a reading.
The library keeps up to three glosses, whatever their length.
The import skips a text that only says that the definition is missing, such as the Thai note “คำนี้ต้องการคำแปล…” (this word needs a translation).

Kaikki gives no reading for many words, although the original Wiktionary page names it.
For a spelling that several JMdict entries share, the import finds the reading in this order.

1. The reading in the Kaikki record
2. The reading above the meaning on the original Wiktionary page
3. The reading in the reviewed list `content/wiktionary/reviewed_readings.tsv`

Kaikki can attach the translations of the Japanese edition to the section of another reading.
These translations go to the main entry unless the reviewed list names another reading.

The column `source` of the reviewed list says what settled each reading.

- `enwiktionary` means the translation tables of the English Wiktionary
- `jmdict` means the meanings in JMdict, including its Russian and German editions
- `AI` means the judgement of an AI session, because the dictionaries do not settle the reading

These dictionaries served only as evidence for the reading.
The app publishes no text from the Russian or German JMdict.

The downloadable attribution lists the edition, dump date and address of each source.
It links to the Wiktionary pages for the headwords the app uses.
[Source downloads and pins](../content/wiktionary/kaikki_sources.json) · [Kaikki](https://kaikki.org/) · [Wiktextract](https://github.com/tatuylonen/wiktextract) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

The separate Yomitan package `JMdict_russian.zip` contains word entries.
KANJIDIC for Yomitan ships English, French, Portuguese and Spanish editions.
EDRDG’s general licence assigns non-English equivalents to their respective compilers.
Warodai publishes its dictionary under CC BY-NC-ND 3.0.
[Yomitan dictionary packages](https://github.com/yomidevs/jmdict-yomitan#downloads) · [EDRDG licence, sections 2 and 6](https://www.edrdg.org/edrdg/licence.html) · [Warodai terms](https://warodai.ru/about/)

## Updating Wiktionary word meanings

The ordinary build reads the reviewed extract in `content/wiktionary/kaikki_word_meanings/` from Git.
Each meaning language has its own file, such as `ru.tsv`.
The column `wiktionary` names the edition that supplies the meaning.
The column `reading` is empty if no source gives the reading, or if the reading does not fit JMdict.
The dictionary update downloads every file in `content/wiktionary/kaikki_sources.json`.
Kaikki can replace a file at the same address.
The update records each edition’s dump date.
It uses the kanji spellings in the new JMdict to rebuild the extract.
For shared spellings without a reading, it also reads the original pages from each Wiktionary.
At the end it prints how many meanings of shared spellings still have no reading.
If it lists `Review stale readings`, remove or correct those rows in `content/wiktionary/reviewed_readings.tsv`, because their meanings changed or now have a reading.
If it stops at `Review reading`, that row needs a reading in JMdict and a known source.
If the update reports `Review main reading`, correct or remove that word in `content/wiktionary/main_readings.tsv`.
Review the source changes and check any local corrections against the new meanings.

The update keeps the downloads of each dump in a separate folder under `.cache/sources/kaikki/`.
It keeps the original pages under `.cache/sources/wiktionary/`.
To rebuild the extract from the recorded dumps, run `npx tsx tools/import-kaikki.ts` after `npm ci`.
If the cache does not hold those dumps, the importer stops and asks for a dictionary update.

Eight editions supply compressed Japanese dictionaries.
The Malay and Thai editions also list some entries separately under the English language name “Japanese”.
The importer uses individual headword files for those entries.
When you update those pins, compare the extract with the full new edition to find any additional headwords.
Spanish and Indonesian use compressed edition-wide files because the available Japanese subsets omit study definitions.
The importer reads Japanese entries one at a time and keeps the kanji spellings in JMdict.

Kaikki marks post-processed Japanese-only downloads as deprecated.
If an edition retires its Japanese-only file, use the raw JSONL download from the edition’s raw data page.
Update the pin.
Review the coverage.

Wiktionary contributors maintain the source entries.
Record local corrections in `content/wiktionary/word_meaning_corrections.json`.
This file groups temporary additions or replacements by language.
Give each affected language code an array of records.
Include the following fields in each record.

- The exact spelling and JMdict ID
- The current list of imported glosses (`null` for a missing entry)
- The proposed list of glosses
- The reason for the correction
- The URL of the upstream entry

The published credits link to the file when it contains corrections.
If an imported meaning changes, the build stops for review.
If the update reports `Review stale`, check the word and its JMdict ID.
Remove or revise that correction before you repeat the update.
When Kanji Studio maintainers update the dictionary pin, they review the records in Git.
Remove a correction once the pinned dictionary includes it.
After you remove the last correction, remove the file.

For a wording correction, the owner can propose an edit on the cited Wiktionary page.
Give the Japanese headword, reading, original text, proposed text and evidence from the local record.
If the source entry already has the intended meaning, check a newer dictionary release before proposing an edit.
If a meaning disappears during extraction or conversion, identify the first tool that omits it.
The owner can report the problem to the maintainers of that tool.
In either case, the project owner reviews the evidence and submits any upstream proposal.

## Stroke drawings and parts

Japanese stroke paths and component groups are from KanjiVG by Ulrich Apel and contributors, release `r20260714`.
The app extracts ordered paths and component ranges from their SVG files.
The original drawings carry the Creative Commons Attribution-ShareAlike 3.0 licence.
[KanjiVG](https://kanjivg.tagaini.net/) · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)

## Redistribution review

The project uses CC BY-SA 4.0 for its adaptations where the source permits it.
Individual contributions retain the conditions set by their rights holders.
EDRDG expressly lists KANJIDIC2 and the Japanese and English components of JMdict under CC BY-SA 4.0 and permits commercial use with attribution.
Section 6 directs distributors of other JMdict translations to obtain the compilers’ approval.
[EDRDG licence §§2–6](https://www.edrdg.org/edrdg/licence.html)

The project has no established grant to redistribute the French and Spanish **word definitions** from JMdict.
The build omits those definitions.
EDRDG identifies the Dictionnaire français-japonais and JMdict Internationalization projects for French, and Hispadic and Francisco Barberán’s RUI dictionary for Spanish.
The French project’s published copyright page refers to older conditions on commercial use.
EDRDG records permission to include RUI in its dictionary.

For French and Spanish, the app displays a word's Wiktionary meaning if the Kaikki extract supplies one.
Otherwise, the app displays the English definition.
Wikipedia and KANJIDIC2 supply the meanings of individual kanji in those languages.
[EDRDG source descriptions](https://www.edrdg.org/wwwjdic/wwwjdicinf.html) · [French project copyright](http://dico.fj.free.fr/copyright.php)

The Wikipedia extract ships with links to source revisions.
The published `data/wiktionary-headwords.tsv` links each reused headword to the contributing Wiktionary page, whose history identifies its contributors.
[Wikimedia terms §7](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use) · [Kaikki data sources and licensing](https://kaikki.org/dictionary/)

EDRDG also calls for a regular refresh procedure and gives monthly updates as its example for web dictionary servers.
Each build checks the fixed input versions.
Rebuilding with the same pins does not refresh the dictionaries.
The project checks the upstream releases monthly and reviews each dictionary update in a pull request.

## Study levels and popularity

JLPT filters use Jonathan Waller’s unofficial study lists, compiled into Kanji Data by David Luz Gouveia.
The build selects the modern level field for matching jōyō kanji.
[Waller’s reuse grant (CC BY)](https://www.tanos.co.uk/jlpt/sharing/) · [Pinned Kanji Data revision](https://github.com/davidluzgouveia/kanji-data/tree/00fd7079c3890f430759536f91aa5e854ec0ca4f)

Kanji Data also supplies the following [MIT notice](https://raw.githubusercontent.com/davidluzgouveia/kanji-data/00fd7079c3890f430759536f91aa5e854ec0ca4f/LICENSE).

> MIT License
>
> Copyright (c) 2019 David Gouveia
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

Single-kanji popularity follows the KANJIDIC2 newspaper frequency rank.
Compound popularity follows spelling rank in Hermit Dave’s Japanese FrequencyWords list from the OpenSubtitles 2016 corpus.
The build retains matching ranks from the 50,000-word list.
[FrequencyWords source and credits](https://github.com/hermitdave/FrequencyWords/tree/525f9b560de45753a5ea01069454e72e9aa541c6) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

## Minchō display font

Google Fonts serves the regular weight of Noto Serif JP when the learner selects Minchō.
Noto Serif JP uses the SIL Open Font License 1.1.
[Google Fonts specimen](https://fonts.google.com/noto/specimen/Noto+Serif+JP) · [Licence](https://openfontlicense.org/open-font-license-official-text/)

## Tenshotai display font

When the learner selects **Seal script**, the app uses Shuowen Seal from zhuanshu-tools.
The browser downloads the publisher’s WOFF2 files from jsDelivr as the displayed kanji require them.
[Source font files at the pinned revision](https://github.com/Ivan666jjj/zhuanshu-tools/tree/0f5adbc5509ce2c488e0c98fd824b7e092ae8b9a/fonts/slices)

Two sources supply the small-seal outlines.

- Kaiyuan Small Seal Font Contributors (SIL Open Font License 1.1)
- CNS11643 Shuowen collection (Taiwan Open Government Data License 1.0)

The font publisher used Unicode’s SealSources data to map historical seal characters to modern ones.
Kanji Studio imports font coverage from the publisher’s specimen.
The Unicode notice credits that data source.
Displaying ordinary Japanese text in UTF-8 requires no such notice.
[Upstream credits](https://github.com/Ivan666jjj/zhuanshu-tools/blob/0f5adbc5509ce2c488e0c98fd824b7e092ae8b9a/字形来源与授权.md)

數位發展部，CNS11643中文標準交換碼全字庫網站，https://www.cns11643.gov.tw

The app’s **Data sources → Font credits and licences** link opens `THIRD_PARTY_NOTICES.txt`.
[Unicode License v3](https://www.unicode.org/license.txt) allows the copyright and permission notice to appear in associated documentation.
At build time, `tools/prepare-assets.ts` includes `web/assets/tenshotai/shuowen-seal-notices.txt` in the published notices.
It contains the CNS11643 attribution, the Kaiyuan copyright and licence, and the Unicode copyright and permission notice.

To refresh the stylesheet and character coverage, download the [pinned specimen](https://github.com/Ivan666jjj/zhuanshu-tools/blob/0f5adbc5509ce2c488e0c98fd824b7e092ae8b9a/篆书卡片.html) as raw HTML.
Run `npx tsx tools/generate-seal-stylesheet.ts SPECIMEN.html`.

For each font file, the script keeps the characters in its Unicode ranges that also appear in `content/wikipedia/kanji_meanings.tsv`.
The resulting `web/assets/tenshotai/shuowen-seal.css` tells the browser which font file supplies each study kanji.
At build time, `shuowenSupportedKanji` in `vite.config.ts` collects those characters for the app.
On the kanji page, `SealFallbackNote` in `web/src/KanjiStyle.tsx` uses this list.
It explains when Seal script has no form for the selected kanji.
