# Free kanji data: what exists and what we use

The coverage survey uses the jmdict-simplified, KanjiVG and Kanji alive versions pinned in `tools/sources.ts`.
Run `npx tsx tools/survey-sources.ts` to repeat the counts and inspect the sample entry for 電.
The survey caches downloads in `.cache/sources/`.

The [plan](plan.md) describes how the app can use each source.
The **Today** column below identifies the sources now in use.
The [attribution record](attribution.md) gives the version, credit and licence of each source the app uses.
It also covers materials outside this survey.
These include Wikipedia's kanji lists, Kaikki’s Wiktionary extracts, the word frequency list and the fonts.

## Terms

- **Kanji** are the Chinese characters that people use to write Japanese.
- **Jōyō kanji** (常用漢字, "kanji for common use") form the official list of 2,136 kanji for everyday writing.
  The last revision was in 2010.
  The app covers this list first.
- **Kyōiku kanji** (教育漢字, "education kanji") are the 1,026 jōyō kanji that children learn in primary school.
  Each kanji belongs to one of the six school grades.
- **Jinmeiyō kanji** (人名用漢字, "kanji for personal names") include 863 more kanji that people can use in names.
- **On'yomi** and **kun'yomi** are the two kinds of readings.
  An on'yomi comes from Chinese and occurs mostly in compound words.
  For example, 電 has the reading デン (den).
  A kun'yomi is a native Japanese word that the kanji represents.
  For example, 雨 has the reading あめ (ame, "rain").
- A **radical** (部首, bushu) is the part that a dictionary uses to classify a kanji.
  There are 214 classical radicals.
  The radical of 電 is 雨 ("rain"), number 173.
- A **component** is any recognisable part of a kanji.
  The radical is one of its components.
- A **phonetic component** originally gave a clue to the kanji's sound.
- **Stroke order** tells you which stroke to write next and in which direction.
  Japanese schools teach one fixed order.
- An **IDS** (Ideographic Description Sequence) uses Unicode text to describe how the parts of a character fit together.
  For example, `⿱雨电` means "雨 above 电".
- The **JLPT** is the Japanese-Language Proficiency Test.
  Its levels range from N5 (easiest) to N1.

## At a glance

| Source | What it gives | Coverage (measured) | Licence | Planned use | Today |
|---|---|---|---|---|---|
| [KanjiVG](https://kanjivg.tagaini.net/) | Stroke shapes, order, direction and type labels. A tree groups strokes into components and marks radicals and phonetic components. | 6,431 kanji, every jōyō kanji | CC BY-SA 3.0 | drawing, animation, writing check, breakdown into parts | shipped, without the animation |
| [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project) (EDRDG) | meanings, on/kun readings, name readings, stroke count, school grade, old JLPT level, newspaper frequency, radical number, indexes of printed dictionaries | 13,108 kanji | CC BY-SA 4.0 and the EDRDG terms | the facts about each kanji | shipped |
| [KRADFILE / RADKFILE](https://www.edrdg.org/krad/kradinf.html) (EDRDG) | each kanji's visible elements, and the reverse index | 12,156 kanji, 253 elements | CC BY-SA 4.0 and the EDRDG terms | search by parts | planned |
| [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project) (EDRDG) | word spellings, readings, meanings and a "common word" mark | 219,426 entries, 22,680 common | CC BY-SA 4.0 and the EDRDG terms | example words, reading practice | shipped, as example words and compound recognition |
| [jmdict-simplified](https://github.com/scriptin/jmdict-simplified) | the EDRDG files above as versioned JSON releases | weekly releases | CC BY-SA 4.0 | how the pipeline downloads them | in use |
| [Kanji alive](https://github.com/kanjialive/kanji-data-media) | Japanese names and positions of radicals, example words with audio, stroke-order videos | 1,234 jōyō kanji and 々 | CC BY 4.0 | radical names, audio | planned |
| [Tatoeba](https://tatoeba.org/en/downloads) | example sentences with translations | not surveyed | CC BY 2.0 FR | example sentences | planned |
| [kanji-frequency](https://github.com/scriptin/kanji-frequency) | how often each kanji appears in literature, Wikipedia and news | not surveyed | CC BY 4.0 | learning order | Unused. The app uses the newspaper rank from KANJIDIC2. |
| JLPT lists by Jonathan Waller | unofficial N5–N1 kanji lists | not surveyed | CC BY | JLPT order | shipped, through the Kanji Data compilation |
| Klee One, Noto Sans JP, Noto Serif JP | fonts | — | SIL OFL 1.1 | text display | Google Fonts serves Noto Serif JP for Minchō |

## KanjiVG: strokes and the component tree

KanjiVG provides one SVG drawing per character on a 109 × 109 grid.
Each stroke has one SVG path.
The paths follow the writing order and direction.
The `kvg:type` attribute identifies the stroke type.
For example, ㇐ marks a horizontal stroke and ㇑ marks a vertical stroke.
The symbol ㇟ marks a vertical stroke that bends right and ends in a hook.

KanjiVG groups paths by component.
The groups form a tree.
Each group links a component to its strokes, so the app can colour each component on screen.

| Group attribute | What it records |
| --- | --- |
| `kvg:element` | The component |
| `kvg:position` | Its position, such as top, bottom or left |
| `kvg:radical` | Whether it is the radical |
| `kvg:phon` | Whether it is the phonetic component |

The survey used the "main" file set from release `r20260714`.

- The 6,703 files cover 6,431 kanji, 184 kana and 88 other characters, such as punctuation and stroke shapes.
- KanjiVG covers all 2,136 jōyō kanji.
- KanjiVG covers 774 of the 863 jinmeiyō kanji.
  Of the 89 missing kanji, 82 are older jōyō forms that people still use in names.
  KANJIDIC2 assigns these forms to grade 10, for example 德 for 徳.
  The other 7 are name kanji in grade 9, such as 俠 and 蠟.
  Unicode encodes 57 of the 89 as CJK compatibility characters.
  Unicode normalisation maps each of these to a character in KanjiVG.
- KanjiVG's stroke count matches KANJIDIC2's preferred count for 2,127 jōyō kanji.
  The other 9 kanji (僅 牙 葛 謎 賭 遜 遡 餅 餌) joined the list in 2010.
  Each has two accepted forms that differ by one stroke.
  For example, 謎 has 16 or 17 strokes because 辶 can have one or two dots.
  KanjiVG's count is among KANJIDIC2's listed counts for each of them.
  The writing check must accept both shapes.
- KanjiVG divides 2,069 jōyō kanji into named components.
  It treats the following 67 as single shapes.

  日一人大十二月生金入手力子目田八小山女川水口土木車火竹王夕雨耳糸長米用心西工食門戸父肉毛牛刀弓面身皮皿氏欠臣示非士片己寸缶舟乙又臼斤巾.
- The jōyō kanji use 866 distinct components.
  491 of them are jōyō kanji themselves.
  The other 375 need names and meanings that a learner understands.
  - KANJIDIC2 has entries for 326 of these components, with English meanings for 315.
    For a radical shape, the meaning is often only a label, such as "radical number 9" for 亻.
  - 47 components have no entry, including radical shapes such as ⻌ and ⻖.
  - 2 have no Unicode character.
    KanjiVG calls them `CDP-8CB8` and `CDP-8BC4`.
- The most frequent components are 丿 (in 510 jōyō kanji), 亠 (190), 亻 (185), 丶 (146), 冖 (129) and 氵 (122).
- 1,293 jōyō kanji have a component marked phonetic.

## KANJIDIC2: facts about each kanji

The Electronic Dictionary Research and Development Group (EDRDG) maintains KANJIDIC2.
This database has one record per kanji.

- The 13,108 characters include 2,136 jōyō kanji (1,026 of them kyōiku), 863 jinmeiyō kanji and rarer characters.
- KANJIDIC2 gives meanings in four languages.
  Of the jōyō kanji, all 2,136 have English meanings, 2,063 Spanish, 1,987 French and 1,939 Portuguese.
  An interface in another language, such as Russian, needs a separate source for meanings.
- KANJIDIC2 lists newspaper frequency ranks for 2,501 kanji, including 2,037 jōyō kanji.
  Rank 1 indicates the most frequent kanji.
- The JLPT field uses the four levels from before 2010.
  From level 4 (easiest) to the hardest, the counts are 103, 181, 739 and 1,207 kanji.
  KANJIDIC2 omits the current N5–N1 levels.
- School grades 1–6 cover the kyōiku kanji.
  Grade 8 covers the other jōyō kanji.
  Grade 9 covers jinmeiyō kanji and grade 10 covers jinmeiyō forms of jōyō kanji.
- Other fields give the classical radical number and the stroke count (preferred count first, then common miscounts).
  They also give on and kun readings, name readings and index numbers for printed dictionaries and textbooks.

## KRADFILE and RADKFILE: search by parts

KRADFILE lists the visible elements that a learner can identify in each kanji.
RADKFILE lists the kanji that contain each element.
For example, the flat list in KRADFILE gives 電 → 雨 田 乙.
The KanjiVG tree for 電 places 雨 above 日 and one hooked stroke.

The files cover 12,156 kanji and 253 elements.
They include every jōyō kanji except 剝 and 𠮟.
These two additions from 2010 fall outside the character sets of the files.
The files include their common variants 剥 and 叱.

The element 雨 appears in 123 kanji.
The following 16 belong to the jōyō list.

儒曇漏雨雪雰雲零雷電需震霊霜霧露.

## JMdict: words

JMdict is the EDRDG's Japanese dictionary of words.
The survey used the English edition.

- Of the 219,426 entries, JMdict marks 22,680 as common.
  These words appear in lists that JMdict uses to assign this mark, such as a newspaper frequency list.
- The median number of common words per jōyō kanji is 8.
  Of the jōyō kanji, 40 have none and 371 have fewer than 3.
  The builder also considers entries without the common mark, as [decision 1.3](decisions/01-study-and-data.md) describes.
- 電 appears in 57 common words, for example 電話 でんわ "telephone call", 家電 かでん "household appliances" and 乾電池 かんでんち "dry cell battery".

The jmdict-simplified releases also carry JMdict's Dutch, French, German, Hungarian, Russian, Slovenian, Spanish and Swedish meanings.
The EDRDG licence leaves the copyright of those non-English meanings with the people who compiled them.

## jmdict-simplified: versioned downloads

The EDRDG replaces its files in place every day without version names.
Each week, jmdict-simplified publishes JMdict, KANJIDIC2, KRADFILE and RADKFILE as JSON files.
Each release has a version name such as `3.6.2+20261208010459`.
The [attribution record](attribution.md) documents the source-specific terms, including the separate rights in non-English JMdict translations.
The build uses a fixed release so that you can repeat it exactly.

EDRDG requires regular dictionary updates and gives monthly updates as its example for web dictionary servers.
The project needs a regular review of its pinned versions.

## Kanji alive: radical names and audio

Kanji alive publishes its data under CC BY 4.0.
Give credit to Kanji alive.
Include a link to the source.
Describe your changes.

The 1,235 entries cover the 1,234 jōyō kanji that Kanji alive teaches and the repetition mark 々.
They cover 1,008 of the 1,026 kyōiku kanji.

For each kanji, the entry gives the shape, Japanese name, meaning and position of the radical.
For example, 雨 takes the form ⻗ at the top of a kanji.
Its name is あめかんむり (amekanmuri) and its meaning is "rain".
The position name かんむり (kanmuri, "crown") means "on top".

Kanji alive includes example words with English meanings and audio recordings.
It also provides stroke-order videos and a table of radical names in `japanese-radicals.csv`.
Its mnemonic hints are not part of the open data.

## Sentences, frequency and JLPT levels

These were not part of the survey.

- **Tatoeba** publishes example sentences with translations under CC BY 2.0 FR.
  Many of its Japanese–English pairs come from the Tanaka corpus, which is in the public domain.
  The `jmdict-examples-eng` file from jmdict-simplified links some pairs to JMdict word senses.
- **kanji-frequency** counts how often each kanji appears in Aozora Bunko (a library of public-domain literature), Wikipedia and news, under CC BY 4.0.
  KANJIDIC2's newspaper ranks are older and cover only 2,501 kanji.
- The **JLPT** organisers stopped publishing kanji lists in 2010.
  Jonathan Waller's N5–N1 lists (CC BY) are the usual unofficial basis, copied in several open repositories.

## Fonts

- Klee One (by Fontworks, SIL Open Font License 1.1) resembles neat handwriting.
  Its description calls it a textbook-style font.
- Normal uses the device’s installed fonts.
  The [attribution record](attribution.md#minchō-display-font) identifies the providers and licences for the optional Minchō and Seal styles.
  The app does not ship Klee One.

Printed and handwritten forms differ for some kanji.
A common example is 令.
For this reason, writing practice uses the stroke paths from KanjiVG.

## Considered and not used

| Source | What it is | Why not |
|---|---|---|
| Hanzi Writer's data, from Make Me a Hanzi | stroke data for Chinese characters | Some Chinese shapes and stroke orders differ from the Japanese ones. The Arphic Public License applies. |
| animCJK, folder `svgsJa` | stroke drawings of 7,368 Japanese characters and components, with IDS breakdowns (`⿱雨电` for 電) | The Arphic Public License covers the drawings from Arphic fonts. The LGPL covers the rest. The drawings could help us check KanjiVG at build time. We would exclude them from the app. |
| CHISE IDS, cjkvi-ids | IDS breakdowns of all CJK characters | GPL v2, which would extend to the data we ship |
| cjk-decomp | graphical breakdowns of about 75,000 characters, Apache-2.0 | Its README says that duplicate intermediate parts still need cleanup. We keep it as a fallback for kanji outside KanjiVG. |
| Kanjium | pitch accent of 124,137 words, lookalike kanji, phonetic series and variants under CC BY-SA 4.0 | The first version does not need it. It could supply pitch accents for reading practice. |
| WaniKani and Heisig's "Remembering the Kanji" | mnemonics, keywords, stories | copyrighted, not free to reuse |
| ETL Character Database (AIST), set ETL9B | scanned real handwriting of 3,036 characters (2,965 kanji and 71 hiragana) | Use is free with a citation. The terms do not specify whether they permit commercial use. Ask AIST before you rely on this data. Only the neural recogniser in milestone M6 would use it. |
| KanjiCanvas | a stroke-based kanji recogniser in JavaScript, MIT licence | It gives a baseline for comparison with our recogniser. Check the source of the reference patterns before you ship them. |
| Zinnia with the Tegaki models | a C++ handwriting recogniser (BSD) with Japanese models (LGPL or CC BY-SA) | It would need a WebAssembly build. A matcher that uses KanjiVG data is simpler. |
| Unihan (Unicode) | radical and stroke indexes, readings and meanings, under the Unicode licence | no component breakdown (revision 41 of its specification, UAX #38, has no IDS field) |

## Licences in practice

- **CC BY-SA** applies to KanjiVG (3.0) and to KANJIDIC2, KRADFILE, Japanese–English JMdict and Kanjium (4.0).
  We must publish the data we build from these sources under CC BY-SA with credit.
  KanjiVG adaptations may use the later CC BY-SA 4.0 licence.
  Other contributions retain their source terms.

  The usual interpretation treats the app's code as a separate work that may use any licence.
  Under this interpretation, the data belongs in its own folder with a separate licence file.
  Ask a lawyer to check this interpretation before a commercial launch.

- **The EDRDG's own terms** apply in addition to CC BY-SA 4.0 ([licence](https://www.edrdg.org/edrdg/licence.html)).
  The terms permit commercial use.
  The app need not be open source.
  Jack Halpern provides the SKIP codes in KANJIDIC2 under a separate CC BY-SA 4.0 licence.
  The app does not need these codes.

  - Credit the files on an "About" or "Sources" screen.
  - Link to the files there.
    A launch screen alone is insufficient.
  - Claim no copyright over the EDRDG's material.
  - Update the data regularly (monthly for websites).

- **CC BY** covers Kanji alive 4.0, kanji-frequency 4.0, Tatoeba 2.0 FR and Waller's lists.
  Give credit to the source.
  Include a link.
  Describe your changes.
- You may bundle **SIL OFL** fonts for free.
  You may not sell the font files on their own.
