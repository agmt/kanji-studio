# Practice in Kanji Studio

Choose a **Study list** in **Settings** or in a practice mode.
Each session has up to ten cards.

| Mode | What to do |
| --- | --- |
| **Recognition** | Choose the meaning of a kanji or a two-kanji word. |
| **Reading** | Choose or type a reading of the [selected type](#reading-practice). |
| **Writing** | Draw the kanji from its meaning, its readings, or both. |

After each answer, the kanji entry shows readings, meanings, and examples.
For a compound, select either kanji to see its entry.
Select a component to see its readings, meanings, and example words.
If the component has no examples, the app shows examples for the full kanji.

To open a kanji directly, append `#/kanji/電` to the site URL.
In **Kanji library**, search by kanji, meaning, or reading.
You can use either kana script and omit dictionary punctuation.
Use **Filter by school grade** to narrow the results.

## Reading practice

Use **Reading type** in **Reading** or **Settings** to choose **Kun’yomi (native Japanese)** or **On’yomi (from Chinese)**.
The default is kun’yomi.
The browser remembers your choice.
When you change the type, a new session starts.
It skips kanji that lack the selected reading type.
For 山, choose やま for kun’yomi or サン for on’yomi.

In **Settings → Reading answers**, choose **Multiple choice** or **Type a reading in kana**.
You can type any listed reading of the selected type in hiragana or katakana.
You can omit dictionary punctuation.

## Study lists

- Choose a school year or one of five estimated JLPT levels.
  To make your own list, use **Custom lists**.
  A compound uses only kanji from the list.
- **Repetition** starts with your weakest prompts in this mode and language.
  It uses first-try accuracy for **Recognition** and **Reading**.
  For **Writing**, it uses your average drawing score.
  Retries count toward this score.
- **All** starts with frequent prompts and includes new ones.
  A prompt leaves the list at 70% recognition accuracy in the selected language.
  In **Reading** and **Writing**, **Practice again** continues with the next card.
  The list restarts after the last card or when you leave the practice page.
  **Recognition** always starts with the most frequent eligible prompt.

## Stroke scores

In **Settings → Minimum stroke quality**, the defaults are 50% for placement and 85% for shape.
The TypeScript checker compares each stroke with the KanjiVG drawing.
If the length, direction, or stroke order is wrong, that try scores zero.

The app shows the placement and shape scores for each try in the right direction and order.
It averages the two scores, then averages all tries for each stroke.
Each stroke has equal weight in the final score.
Hints affect the first-try result and leave the drawing score unchanged.
For older reviews without a drawing score, a correct first try counts as 100%.
A missed first try counts as 0%.

After a missed stroke, the pad tells you what to try again.
**Show next stroke** draws the next stroke in grey, so that you see its direction.
**Show answer** quickly draws the rest of the kanji in the correct order and ends the card.
The app saves that card as **Needs practice**, and it counts as 0%.
If your system asks for reduced motion, the strokes appear without the animation.
The finished drawing stays on the pad.
Select **Next** or **Finish session** to continue.

## Languages and fonts

Use **Language for meanings** at the top of the page or in **Settings** to choose one of 17 languages.
If you change it during practice, the session, your answers, and the drawn strokes stay.
If a translation is missing, the app shows English.
All answer choices on a **Recognition** card use the same language.
If a Japanese example reveals the answer, **Recognition** and **Writing** show a shorter clue.
The kanji entry keeps the full meaning.
To compare translations, select **Data sources → Download kanji meanings (TSV)**.

Use **Kanji script** at the top of the page or in **Settings** to change the typeface.
The browser saves your choice.

| Style | Font |
| --- | --- |
| **Normal** | An installed font |
| **Minchō (serif)** | Noto Serif JP from Google Fonts |
| **Seal script (tenshotai)** | [Shuowen Seal](attribution.md#tenshotai-display-font) from jsDelivr for 1,733 of the 2,136 kanji |

Kanji without a seal form use normal type.
If a font download fails, the browser uses an installed font.
Stroke diagrams always show modern Japanese forms.

## Save your progress

The browser saves each answer in IndexedDB.
The browser keeps a separate history for each profile and site origin.
If you clear site data, you lose that history.

To save a copy, select **Progress → Export JSON**.
The unencrypted file contains your settings, review history, format version, and export time.
Each review records the date, mode, prompt, language, and first-try result.
The app cannot import this file.
