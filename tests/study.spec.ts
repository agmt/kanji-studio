import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { Kanji, Review, Settings, Word } from '../web/src/model';

async function settings(page: Page) {
  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
}
async function exportFile(page: Page) {
  await page.goto('/#/progress');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).click();
  return JSON.parse(await readFile((await (await download).path())!, 'utf8')) as {
    version: number;
    reviews: Review[];
    settings: Settings;
  };
}

async function drawStroke(page: Page, reverse = false, offset = 0) {
  const pad = page.getByLabel('Kanji writing pad');
  // The pad ends below the default viewport, and a stroke that starts there never reaches it.
  await pad.scrollIntoViewIfNeeded();
  const points = await pad.evaluate((svg, offset) => {
    const path = svg.querySelectorAll<SVGPathElement>('path[stroke="transparent"]')[offset];
    const matrix = path.getScreenCTM()!;
    return Array.from({ length: 33 }, (_, i) => {
      const p = path.getPointAtLength((path.getTotalLength() * i) / 32).matrixTransform(matrix);
      return [p.x, p.y];
    });
  }, offset);
  if (reverse) points.reverse();
  await page.mouse.move(points[0][0], points[0][1]);
  await page.mouse.down();
  for (const [x, y] of points.slice(1)) await page.mouse.move(x, y);
  await page.mouse.up();
}

test('recognition session saves ten reviews and exports readable JSON after reload', async ({
  page,
}) => {
  // Keep the ten introductory cards together so the network assertions are reproducible.
  await page.addInitScript(() => { Math.random = () => 0.999999; });
  const detailRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/\/data\/(kanji|batches)\//.test(path)) detailRequests.push(path);
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start practice' }).click();
  const entries: Kanji[] = await (await page.request.get('/data/index.json')).json();
  expect(detailRequests).toEqual([]);
  for (let i = 0; i < 10; i++) {
    const char = await page.locator('.prompt-kanji').innerText();
    const expected = entries.find((k) => k.char === char)!.meanings.en![0];
    await expect(page.locator('.entry-title')).toHaveCount(0);
    await page
      .locator('.choices button')
      .filter({ has: page.getByText(expected, { exact: true }) })
      .click();
    await expect(page.getByRole('status')).toHaveText('Correct');
    await expect(page.locator('.entry-title')).toHaveText(char + ' ' + expected);
    await expect(page.getByLabel('Stroke diagram of ' + char)).toBeVisible();
    await page.getByRole('button', { name: i === 9 ? 'Finish session' : 'Next card' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible();
  await page.goto('/#/kanji/山');
  await expect(page.getByLabel('Stroke diagram of 山')).toBeVisible();
  expect(detailRequests).toHaveLength(2);
  expect(new Set(detailRequests).size).toBe(2);
  expect(detailRequests.every((path) => path.startsWith('/data/batches/'))).toBe(true);
  await page.reload();
  const file = await exportFile(page);
  expect(file.version).toBe(1);
  expect(file.reviews).toHaveLength(10);
  expect(new Set(file.reviews.map((r) => r.text)).size).toBe(10);
  expect(file.reviews.every((r) => r.correct && r.mode === 'recognition')).toBe(true);
});

test('isolated entries use single files and failed detail requests can be retried', async ({ page }) => {
  const paths: string[] = [];
  let offline = false;
  await page.route(/\/data\/(kanji|batches)\//, async (route) => {
    paths.push(new URL(route.request().url()).pathname);
    if (offline) await route.fulfill({ status: 503, body: '' });
    else await route.continue();
  });
  await page.addInitScript(() => { Math.random = () => 0.999999; });
  await page.goto('/#/kanji/海');
  await expect(page.getByLabel('Stroke diagram of 海')).toBeVisible();
  expect(paths).toEqual(['/data/kanji/6d77.json']);
  offline = true;
  await page.goto('/#/practice/writing');
  const retry = page.getByRole('button', { name: 'Retry loading the writing pad' });
  await expect(retry).toBeVisible();
  expect(paths.slice(1)).toEqual([expect.stringContaining('/data/batches/'), '/data/kanji/5c71.json']);
  offline = false;
  await retry.click();
  await expect(page.getByLabel('Kanji writing pad')).toBeVisible();
  expect(paths.slice(3)).toEqual([paths[1]]);
});

test('French compounds use their Wiktionary meaning, fall back to English, and review each constituent in French', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Math.random = () => 0.999999;
  });
  await settings(page);
  await page.getByLabel('Language for meanings').selectOption('fr');
  await page.getByLabel('Recognition prompts').selectOption('words');
  await page.goto('/#/practice/recognition');
  const char = await page.locator('.prompt-kanji').innerText();
  expect([...char]).toHaveLength(2);
  const words: Word[] = await (await page.request.get('/data/words.json')).json();
  expect(words.find((w) => w.text === '火山')?.meanings.fr).toEqual(['Volcan.']);
  const word = words.find((w) => w.text === char)!;
  expect(word.meanings.fr).toBeUndefined();
  await expect(page.getByRole('heading', { name: 'What does this mean in English?' })).toBeVisible();
  await expect(page.locator('.choices button span[lang="en"]')).toHaveCount(4);
  await page
    .locator('.choices button')
    .filter({ has: page.getByText(word.meanings.en![0], { exact: true }) })
    .click();
  await expect(page.getByRole('status')).toHaveText('Correct');
  const characters = page.getByRole('group', { name: 'Kanji in this word' });
  const [first, second] = [...char];
  await expect(characters.getByRole('button', { name: first, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  const library: Kanji[] = await (await page.request.get('/data/index.json')).json();
  for (const selected of [first, second, first]) {
    await characters.getByRole('button', { name: selected, exact: true }).click();
    const item = library.find((k) => k.char === selected)!;
    await expect(page.locator('.entry-title')).toHaveText(selected + ' ' + item.meanings.fr![0]);
    await expect(page.getByRole('heading', { name: 'Example words' })).toBeVisible();
    await expect(page.getByLabel('Stroke diagram of ' + selected)).toBeVisible();
    await expect(page).toHaveURL(/#\/practice\/recognition$/);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Next card' }).click();
  await expect(page.getByText('Card 2 / 10')).toBeVisible();
  await expect(characters).toHaveCount(0);
  await expect(page.locator('.entry-title')).toHaveCount(0);
  const file = await exportFile(page);
  expect(file.reviews).toHaveLength(1);
  expect(file.reviews[0]).toMatchObject({ language: 'fr', text: char });
  expect(file.settings.recognition).toBe('words');
  await page.goto('/#/practice/recognition');
  await page.getByRole('combobox', { name: 'Study list', exact: true }).selectOption('custom');
  await page.getByLabel('List name').fill('Volcano');
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('火山');
  await page.getByRole('button', { name: 'Save list' }).click();
  await expect(page.locator('.prompt-kanji')).toHaveText('火山');
  await expect(page.getByRole('heading', { name: 'What does this mean?' })).toBeVisible();
  await expect(page.locator('.choices button span[lang="fr"]')).toHaveCount(4);
  await page
    .locator('.choices button')
    .filter({ has: page.getByText('Volcan.', { exact: true }) })
    .click();
  await expect(page.getByRole('status')).toHaveText('Correct');
});

test('reading accepts another listed reading and handles a wrong choice', async ({ page }) => {
  const entries: Kanji[] = await (await page.request.get('/data/index.json')).json();
  await settings(page);
  await page.getByLabel('Reading answers').selectOption('type');
  await page.goto('/#/practice/reading');
  const char = await page.locator('.prompt-kanji').innerText();
  const item = entries.find((c) => c.char === char)!;
  const kana = item.kun
    .at(-1)!
    .replace(/[.\-]/g, '')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0)! - 96));
  await page.getByLabel('Enter one reading in kana').fill(kana);
  await expect(page.locator('.entry-title')).toHaveCount(0);
  await page.getByRole('button', { name: 'Check reading' }).click();
  await expect(page.getByRole('status')).toHaveText('Correct');
  await expect(page.locator('.entry-title')).toHaveText(char + ' ' + item.meanings.en![0]);
  await expect(page.getByRole('heading', { name: 'Kun’yomi' })).toBeVisible();
  await settings(page);
  await page.getByLabel('Reading answers').selectOption('choice');
  await page.goto('/#/practice/reading');
  const current = await page.locator('.prompt-kanji').innerText();
  const target = entries.find((c) => c.char === current)!;
  const readings = [...target.on, ...target.kun].map((s) => s.replace(/[.\-]/g, ''));
  const buttons = page.locator('.choices button');
  const choices = await buttons.locator('span').allTextContents();
  await buttons.nth(choices.findIndex((s) => !readings.includes(s))).click();
  await expect(page.getByRole('status')).toHaveText('Review this card');
  await expect(page.locator('.entry-title')).toHaveText(current + ' ' + target.meanings.en![0]);
  await expect(page.getByRole('heading', { name: 'Example words' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Components' })).toBeVisible();
  expect((await exportFile(page)).reviews.map((r) => r.correct)).toEqual([true, false]);
});

test('Reading uses the selected type for the card, choices and solution on a phone', async ({ page }) => {
  // Keep 山 and its answer choices in dictionary order for both reading types.
  await page.addInitScript(() => { Math.random = () => 0.999999; });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/#/practice/reading');
  const type = page.getByRole('combobox', { name: 'Reading type', exact: true });
  const choices = page.locator('.choices button span');
  await expect(type).toHaveValue('kun');
  await expect(page.locator('.prompt-kanji')).toHaveText('山');
  await expect(page.getByRole('heading', { name: 'Choose a kun’yomi' })).toBeVisible();
  await expect(choices).toHaveText(['やま', 'かわ', 'ひ', 'つき']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await type.selectOption('on');
  await expect(page.getByRole('heading', { name: 'Choose an on’yomi' })).toBeVisible();
  await expect(choices).toHaveText(['サン', 'ニチ', 'ゲツ', 'ボク']);
  await page.getByRole('button', { name: /サン/ }).click();
  await expect(page.getByRole('status')).toHaveText('Correct');
  await expect(page.locator('.solution [lang="ja"]')).toHaveText('サン、セン');
  await expect(page.locator('.details .readings').first()).toContainText('やま');
  await settings(page);
  await expect(type).toHaveValue('on');
});

test('typed Reading accepts alternate kana only for the selected reading type', async ({ page }) => {
  await settings(page);
  await page.getByLabel('Reading answers').selectOption('type');
  await page.getByRole('combobox', { name: 'Study list', exact: true }).selectOption('custom');
  await page.getByLabel('List name').fill('Food');
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('食');
  await page.getByRole('button', { name: 'Save list' }).click();
  await page.goto('/#/practice/reading');
  async function check(kana: string, result: string) {
    await expect(page.locator('.prompt-kanji')).toHaveText('食');
    await page.getByLabel('Enter one reading in kana').fill(kana);
    await page.getByRole('button', { name: 'Check reading' }).click();
    await expect(page.getByRole('status')).toHaveText(result);
  }
  await check('タベル', 'Correct');
  await page.reload();
  await check('しょく', 'Review this card');
  await page.getByRole('combobox', { name: 'Reading type', exact: true }).selectOption('on');
  await check('たべる', 'Review this card');
  await page.reload();
  await check('じき', 'Correct');
});

test('Reading skips kanji without the requested reading and lets the learner switch back', async ({ page }) => {
  await page.goto('/#/practice/reading');
  await page.getByRole('combobox', { name: 'Study list', exact: true }).selectOption('custom');
  await page.getByLabel('List name').fill('One reading type each');
  const kanji = page.getByRole('textbox', { name: 'Kanji', exact: true });
  const type = page.getByRole('combobox', { name: 'Reading type', exact: true });
  await kanji.fill('電峠');
  await page.getByRole('button', { name: 'Save list' }).click();
  await expect(page.locator('.prompt-kanji')).toHaveText('峠');
  await expect(page.getByText('Card 1 / 1')).toBeVisible();
  await page.getByRole('button', { name: /とうげ/ }).click();
  await expect(page.getByRole('status')).toHaveText('Correct');
  await type.selectOption('on');
  await expect(page.locator('.prompt-kanji')).toHaveText('電');
  await expect(page.getByText('Card 1 / 1')).toBeVisible();
  await page.getByRole('button', { name: 'Edit list' }).click();
  await kanji.fill('峠');
  await page.getByRole('button', { name: 'Save list' }).click();
  await expect(page.getByText(/No cards with an on’yomi/)).toBeVisible();
  await type.selectOption('kun');
  await expect(page.locator('.prompt-kanji')).toHaveText('峠');
});

test('writing rejects reversal, checks each stroke, and reveals a component review', async ({
  page,
}) => {
  // Preserve the library order to exercise the three distinct strokes of 山.
  await page.addInitScript(() => {
    Math.random = () => 0.999999;
  });
  await settings(page);
  await page.getByLabel('Writing prompts').selectOption('reading');
  await page.goto('/#/practice/writing');
  await expect(page.locator('.writing-prompt [lang="ja"]')).toBeVisible();
  await expect(page.locator('.writing-prompt strong')).toHaveCount(0);
  const pad = page.getByLabel('Kanji writing pad');
  const draw = (reverse?: boolean, offset?: number) => drawStroke(page, reverse, offset);
  await draw(false, 1);
  await expect(page.locator('.writing-pad .meta')).toHaveText('Stroke 1 of 3');
  await expect(page.getByRole('status')).toContainText('That line fits a different stroke in this kanji.');
  await expect(page.locator('.drawing-scores')).toHaveText('');
  await draw(true);
  await expect(page.getByText(/Try that stroke again/)).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Draw it in the other direction.');
  await expect(page.locator('.drawing-scores')).toHaveText('');
  const n = Number((await page.locator('.writing-pad .meta').innerText()).split(' ').at(-1));
  for (let i = 0; i < n; i++) {
    await expect(page.locator('.writing-pad .meta')).toHaveText('Stroke ' + (i + 1) + ' of ' + n);
    if (i === 1) {
      // The third stroke of 山 is 0.39 times as long as the second.
      await draw(false, 1);
      await expect(page.getByRole('status')).toContainText('That line fits a different stroke in this kanji.');
      await expect(page.locator('.drawing-scores')).toHaveText('');
    }
    await draw();
  }
  await expect(page.getByRole('status')).toContainText('Completed with practice');
  const quality = Number((await page.locator('.drawing-scores strong').innerText()).match(/(\d+)%/)![1]);
  expect(quality).toBeGreaterThan(0);
  expect(quality).toBeLessThan(100);
  await expect(page.getByText(/Writing knowledge for 山/)).toContainText(quality + '%');
  await expect(pad.locator('path[stroke="#344258"]')).toHaveCount(n);
  await expect(page.getByRole('heading', { name: 'Meanings' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Example words' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Open kanji page/ })).toHaveCount(0);
  await pad.click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('Card 2 / 10')).toBeVisible();
  await expect(page.locator('.writing-pad .meta')).toContainText('Stroke 1 of');
  await expect(page.getByRole('heading', { name: 'Meanings' })).toHaveCount(0);
  const file = await exportFile(page);
  expect(file.reviews).toHaveLength(1);
  expect(file.reviews[0]).toMatchObject({ mode: 'writing', correct: false, drawingQuality: quality });
  await page.reload();
  await expect(page.locator('.history-list')).toContainText('Drawing quality ' + quality + '%');
  await page.goto('/#/kanji/山');
  await expect(page.getByText(/Writing knowledge for 山/)).toContainText(quality + '%');
});

test('workspace navigation opens each practice mode on desktop and phone', async ({ page }) => {
  const menu = page.getByRole('navigation', { name: 'Workspace' });
  const toggle = page.getByRole('button', { name: 'Toggle navigation' });
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/#/practice');
    if (width === 390) await toggle.click();
    await expect(menu.locator('a[aria-current="page"]')).toHaveText('Recognition');
    for (const label of ['Writing', 'Reading', 'Recognition']) {
      const link = menu.getByRole('link', { name: label, exact: true });
      await expect(link.locator('svg')).toBeVisible();
      await link.click();
      await expect(page).toHaveURL(new RegExp('#/practice/' + label.toLowerCase() + '$'));
      await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible();
      await expect(page.locator('.breadcrumb')).toContainText(label);
      if (width === 390) {
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await toggle.click();
      }
      await expect(menu.locator('a[aria-current="page"]')).toHaveText(label);
    }
  }
});

test('library deep links, component highlights, mobile navigation, and credits', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Toggle navigation' }).click();
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Kanji library' })
    .click();
  await page.getByRole('textbox', { name: 'Search kanji' }).fill('電');
  await page.locator('.kanji-tile').first().click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Example words' })).toBeVisible();
  await page.getByRole('button', { name: /雨/ }).click();
  await expect(page.getByText('Strokes 1–8')).toBeVisible();
  const rain = page.getByRole('region', { name: 'Component 雨' });
  await expect(rain.getByRole('paragraph').getByText('rain', { exact: true })).toBeVisible();
  await expect(rain.getByText('ウ', { exact: true })).toBeVisible();
  await expect(rain.getByText(/あめ、/)).toBeVisible();
  await expect(rain.locator('.examples strong').first()).toContainText('雨');
  expect(await page.locator('.diagram path[stroke="#bd4b36"]').count()).toBe(8);
  await page.getByRole('button', { name: /申V/ }).click();
  const variant = page.getByRole('region', { name: 'Component 申V' });
  await expect(variant.getByText(/Dictionary form 申/)).toBeVisible();
  await expect(rain).toHaveCount(0);
  await page.getByRole('button', { name: 'Whole kanji' }).click();
  await expect(variant).toHaveCount(0);
  await page.goto('/#/kanji/海');
  await page.getByRole('button', { name: /氵/ }).click();
  const water = page.getByRole('region', { name: 'Component 氵' });
  await expect(water.getByText('さんずい')).toBeVisible();
  await expect(water.getByRole('heading', { name: 'Example words with 海' })).toBeVisible();
  await expect(water.locator('.examples strong').first()).toContainText('海');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Toggle navigation' }).click();
  await page.getByRole('link', { name: 'Data sources' }).click();
  await expect(page.getByRole('link', { name: 'KanjiVG', exact: true })).toBeVisible();
  const licences = page.getByRole('link', { name: 'Software and font licences' });
  const notices = await page.request.get(await licences.evaluate((a: HTMLAnchorElement) => a.href));
  const text = await notices.text();
  for (const path of ['node_modules/scheduler/LICENSE', 'web/assets/tenshotai/shuowen-seal-notices.txt']) {
    expect(text).toContain(await readFile(path, 'utf8'));
  }
  const credits = page.getByRole('link', { name: 'Wiktionary headword credits' });
  const sourcePages = await page.request.get(await credits.evaluate((a: HTMLAnchorElement) => a.href));
  expect(await sourcePages.text()).toContain('fr\t火山\thttps://fr.wiktionary.org/wiki/%E7%81%AB%E5%B1%B1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('A kanji page shows the kanji itself above four other words', async ({ page }) => {
  await settings(page);
  await page.getByLabel('Language for meanings').selectOption('fr');
  await page.goto('/#/kanji/水');
  await expect(page.locator('.examples strong')).toHaveText(['水', '湖水', '洪水', '大水', '潜水']);
  await expect(page.locator('.examples > div').first()).toContainText('みずEau comme substance');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('/#/kanji/電');
  await page.getByRole('button', { name: /雨/ }).click();
  const rain = page.getByRole('region', { name: 'Component 雨' }).locator('.examples strong');
  await expect(rain).toHaveCount(5);
  await expect(rain.first()).toHaveText('雨');
});

test('Russian covers the library, practice prompts, compounds, and examples', async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.999999;
  });
  await settings(page);
  await page.getByLabel('Language for meanings').selectOption({ label: 'Русский' });
  const words: Word[] = await (await page.request.get('/data/words.json')).json();
  const meanings = (text: string) => words.find((w) => w.text === text)?.meanings.ru;
  expect(meanings('引力')).toEqual(['физ. сила притяжения, притяжение, тяготение, гравитация']);
  expect(meanings('近郊')).toEqual(['пригород, предместье']);
  expect(meanings('小山')).toBeUndefined();
  await page.goto('/#/kanji/電');
  await page.getByRole('button', { name: /雨/ }).click();
  await expect(
    page.getByRole('region', { name: 'Component 雨' }).getByRole('paragraph').getByText('дождь', { exact: true })
  ).toBeVisible();
  await page.goto('/#/library');
  await page.getByRole('textbox', { name: 'Search kanji' }).fill('гора');
  await page.locator('.kanji-tile[href="#/kanji/山"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/гора/i);
  await expect(page.locator('.examples')).toContainText('вулкан');
  await page.goto('/#/kanji/粘');
  await expect(page.locator('.examples strong')).toHaveText(['粘膜', '粘性', '粘度', '粘着テープ']);
  await page.goto('/#/practice/recognition');
  await page.locator('.choices button').filter({ hasText: /гора/i }).click();
  await expect(page.getByRole('status')).toHaveText('Correct');
  await settings(page);
  await page.getByLabel('Recognition prompts').selectOption('words');
  await page.goto('/#/practice/recognition');
  const list = page.getByRole('combobox', { name: 'Study list', exact: true });
  await list.selectOption('custom');
  await page.getByLabel('List name').fill('Vocabulary');
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('引力');
  await page.getByRole('button', { name: 'Save list' }).click();
  await expect(page.locator('.prompt-kanji')).toHaveText('引力');
  await expect(page.locator('.choices button span[lang="ru"]')).toHaveCount(4);
  await expect(page.getByText('физ. сила притяжения, притяжение, тяготение, гравитация', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit list' }).click();
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('小山');
  await page.getByRole('button', { name: 'Save list' }).click();
  await expect(page.locator('.prompt-kanji')).toHaveText('小山');
  await expect(page.locator('.choices button span[lang="en"]')).toHaveCount(4);
  await page.getByRole('button', { name: /hill/ }).click();
  await expect(page.locator('.solution')).toContainText('hill, knoll (English)');
  await list.selectOption('school');
  await page.goto('/#/practice/writing');
  await expect(page.locator('.writing-prompt strong')).toContainText(/гора/i);
  expect((await exportFile(page)).reviews[0].language).toBe('ru');
});

test('a cached index from before the Tatar import cannot erase its meanings', async ({ page }) => {
  // The old deployment used this bare URL for a dictionary with no Tatar column.
  await page.route('**/data/index.json', async (route) => {
    const old: Kanji[] = await (await route.fetch()).json();
    for (const k of old) delete k.meanings.tt;
    await route.fulfill({ json: old });
  });
  const loaded = page.waitForResponse((res) => new URL(res.url()).pathname === '/data/index.json');
  await settings(page);
  expect(new URL((await loaded).url()).searchParams.get('v')).toMatch(/^[0-9a-f]{64}$/);
  await page.getByLabel('Language for meanings').selectOption('tt');
  await expect(page.getByText('Татарча meanings cover 2,135 of 2,136 study kanji. The rest use English.')).toBeVisible();
  await page.goto('/#/kanji/山');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('山 тау');
  await page.goto('/#/kanji/無');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('nothing (English)');
});

test('Wikipedia languages match the downloadable table and work in kanji practice', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.999999; });
  await settings(page);
  const response = await page.request.get('/data/wikipedia-kanji.tsv');
  expect(response.ok()).toBe(true);
  const [header, ...rows] = (await response.text()).trimEnd().split('\n');
  const languages = header.split('\t').slice(1);
  expect(languages).toHaveLength(17);
  expect(rows).toHaveLength(2136);
  expect(new Set(rows.map((r) => r.split('\t')[0])).size).toBe(2136);
  const selector = page.getByLabel('Language for meanings');
  expect((await selector.locator('option').evaluateAll((options) =>
    options.map((option) => (option as HTMLOptionElement).value))).sort()).toEqual(languages);
  const mountain = rows.find((r) => r.startsWith('山\t'))!.split('\t').slice(1);
  for (const [column, language] of languages.entries()) {
    await selector.selectOption(language);
    await page.goto('/#/practice/writing');
    await expect(page.locator('.writing-prompt strong')).toContainText(mountain[column]);
    await expect(page.locator('.writing-prompt strong span')).toHaveAttribute('lang', language);
    await settings(page);
  }
  await page.getByLabel('Recognition prompts').selectOption('words');
  await selector.selectOption('de');
  await expect(page.getByLabel('Recognition prompts')).toHaveValue('words');
  await page.goto('/#/practice/recognition');
  await expect(page.locator('.prompt-kanji')).toHaveText('一円');
  await expect(page.getByRole('heading', { name: 'What does this mean in English?' })).toBeVisible();
  await expect(page.locator('.choices button span[lang="en"]')).toHaveCount(4);
  await settings(page);
  await page.getByLabel('Recognition prompts').selectOption('kanji');
  await page.goto('/#/practice/recognition');
  await expect(page.locator('.prompt-kanji')).toHaveText('山');
  await page.getByRole('button', { name: /Berg/ }).click();
  await expect(page.getByRole('status')).toHaveText('Correct');
  await expect(page.locator('.entry-title')).toHaveText('山 Berg');
  await settings(page);
  await expect(selector).toHaveValue('de');
  await selector.selectOption('th');
  await page.goto('/#/kanji/山');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('山 ภูเขา');
  await page.goto('/#/kanji/剣');
  await expect(page.locator('.details [lang="en"]').first()).toContainText('(English)');
  await page.goto('/#/practice/recognition');
  await page.getByRole('combobox', { name: 'Study list', exact: true }).selectOption('custom');
  await page.getByLabel('List name').fill('Sword');
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('剣');
  await page.getByRole('button', { name: 'Save list' }).click();
  await expect(page.locator('.prompt-kanji')).toHaveText('剣');
  await expect(page.locator('.choices button span[lang="en"]')).toHaveCount(4);
  await page.getByRole('button', { name: /sabre/ }).click();
  await expect(page.locator('.entry-title')).toHaveText('剣 sabre (English)');
  await page.getByRole('group', { name: 'Practice modes' }).getByRole('link', { name: 'Reading', exact: true }).click();
  await expect(page.locator('.prompt-kanji')).toHaveText('剣');
  await expect(page.locator('.choices button span[lang="ja"]')).toHaveCount(4);
  await page.getByRole('group', { name: 'Practice modes' }).getByRole('link', { name: 'Writing', exact: true }).click();
  await expect(page.locator('.writing-prompt strong [lang="en"]')).toContainText('(English)');
  await expect(page.getByLabel('Kanji writing pad')).toBeVisible();
  await page.goto('/#/library');
  await page.getByRole('textbox', { name: 'Search kanji' }).fill('sabre');
  await expect(page.locator('.kanji-tile[href="#/kanji/剣"]')).toContainText('sabre (English)');
  const history = await exportFile(page);
  expect(history.reviews.map((r) => [r.language, r.text])).toEqual([['de', '山'], ['th', '剣']]);
});

test('placement and shape settings reach the writing pad and survive reload', async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.999999;
  });
  await settings(page);
  const position = page.getByRole('slider', { name: 'Start and end placement' });
  const shape = page.getByRole('slider', { name: 'Stroke shape' });
  await expect(position).toHaveValue('50');
  await expect(shape).toHaveValue('85');

  async function trace(shift: number, bend: number) {
    const pad = page.getByLabel('Kanji writing pad');
    const points = await pad.evaluate(
      (svg, { shift, bend }) => {
        const path = svg.querySelector('path[stroke="transparent"]') as SVGPathElement;
        return Array.from({ length: 33 }, (_, i) => {
          const p = path.getPointAtLength((path.getTotalLength() * i) / 32);
          p.x += shift + bend * Math.sin((Math.PI * i) / 32);
          const screen = p.matrixTransform(path.getScreenCTM()!);
          return [screen.x, screen.y];
        });
      },
      { shift, bend }
    );
    await page.mouse.move(points[0][0], points[0][1]);
    await page.mouse.down();
    for (const [x, y] of points.slice(1)) await page.mouse.move(x, y);
    await page.mouse.up();
  }
  await page.goto('/#/practice/writing');
  await trace(0, 12);
  await expect(page.getByText(/Check the line, bends, and hooks/)).toBeVisible();
  const bentScores = await page.locator('.drawing-scores').innerText();
  expect(Number(bentScores.match(/Shape (\d+)%/)![1])).toBeLessThan(85);
  await trace(17, 0);
  await expect(page.locator('.writing-pad .meta')).toHaveText('Stroke 2 of 3');
  await settings(page);
  await position.fill('87');
  await shape.fill('50');
  await page.reload();
  await expect(position).toHaveValue('87');
  await expect(shape).toHaveValue('50');
  await page.goto('/#/practice/writing');
  await trace(17, 0);
  await expect(page.getByText(/Check where it starts and ends/)).toBeVisible();
  await trace(0, 12);
  await expect(page.locator('.drawing-scores')).toHaveText(bentScores);
  await expect(page.locator('.writing-pad .meta')).toHaveText('Stroke 2 of 3');
  expect((await exportFile(page)).settings).toMatchObject({
    endpointPrecision: 87,
    formPrecision: 50,
  });
});

test('older study settings gain reading and drawing defaults and keep completed reviews', async ({ page }) => {
  await settings(page);
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('kanji-studio', 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(['settings', 'reviews'], 'readwrite');
        tx.objectStore('settings').put(
          { language: 'fr', grade: 3, recognition: 'words', reading: 'type', prompt: 'reading' },
          'study'
        );
        tx.objectStore('reviews').put({
          id: 'existing',
          date: '2025-01-01T00:00:00Z',
          mode: 'reading',
          text: '山',
          correct: true,
          language: 'fr',
        });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      };
    });
  });
  await page.reload();
  await expect(page.getByLabel('Language for meanings')).toHaveValue('fr');
  const type = page.getByRole('combobox', { name: 'Reading type', exact: true });
  await expect(type).toHaveValue('kun');
  const file = await exportFile(page);
  expect(file.settings).toMatchObject({
    grade: 3,
    list: 'school',
    customLists: [],
    kanjiStyle: 'normal',
    readingType: 'kun',
    reading: 'type',
    recognition: 'words',
    prompt: 'reading',
    endpointPrecision: 50,
    formPrecision: 85,
  });
  expect(file.reviews).toHaveLength(1);
  expect(file.reviews[0]).toMatchObject({ id: 'existing', correct: true, text: '山' });
  await settings(page);
  await type.selectOption('on');
  await page.reload();
  await page.goto('/#/practice/reading');
  await expect(type).toHaveValue('on');
  await expect(page.getByRole('heading', { name: 'Enter an on’yomi' })).toBeVisible();
  const updated = await exportFile(page);
  expect(updated.settings).toEqual({ ...file.settings, readingType: 'on' });
  expect(updated.reviews).toEqual(file.reviews);
});

test('named precision settings migrate and writing repetition ranks mean quality alongside older reviews', async ({ page }) => {
  await settings(page);
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('kanji-studio', 1);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(['reviews', 'settings'], 'readwrite');
        tx.objectStore('settings').put({ list: 'repetition', endpointPrecision: 'strict', formPrecision: 'standard' }, 'study');
        const store = tx.objectStore('reviews');
        const base = { date: '2026-01-01', mode: 'writing', language: 'en', correct: true };
        store.put({ ...base, id: 'a', text: '一', drawingQuality: 100 });
        store.put({ ...base, id: 'b', text: '一', drawingQuality: 20 });
        store.put({ ...base, id: 'c', text: '山', correct: false, drawingQuality: 50 });
        store.put({ ...base, id: 'd', text: '火' });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
      request.onerror = () => reject(request.error);
    });
  });
  await page.reload();
  await expect(page.getByRole('slider', { name: 'Start and end placement' })).toHaveValue('85');
  await expect(page.getByRole('slider', { name: 'Stroke shape' })).toHaveValue('70');
  await page.goto('/#/kanji/一');
  await expect(page.getByText(/Writing knowledge for 一/)).toContainText('60%');
  await page.goto('/#/kanji/火');
  await expect(page.getByText(/Writing knowledge for 火/)).toContainText('100%');
  await page.goto('/#/practice/writing');
  await expect(page.getByText('Card 1 / 3')).toBeVisible();
  await expect(page.locator('.writing-prompt')).toContainText('mountain');
});

test('finishing 火 keeps the mobile pad and action in place and opens the entry inline', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Exercise the final-card action with one real dictionary entry and its real stroke paths.
  await page.route((url) => url.pathname === '/data/index.json', async (route) => {
    const response = await route.fetch();
    const library: Kanji[] = await response.json();
    await route.fulfill({ json: library.filter((k) => k.char === '火') });
  });
  await page.goto('/#/practice/writing');
  const pad = page.getByLabel('Kanji writing pad');
  await pad.scrollIntoViewIfNeeded();
  const hint = page.getByRole('button', { name: 'Show next stroke' });
  await expect(hint).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Meanings' })).toHaveCount(0);
  const bounds = await pad.boundingBox();
  const action = await hint.boundingBox();
  for (let i = 0; i < 4; i++) {
    const points = await pad
      .locator('g path')
      .nth(i)
      .evaluate((path: SVGPathElement) =>
        Array.from({ length: 33 }, (_, step) => {
          const p = path
            .getPointAtLength((path.getTotalLength() * step) / 32)
            .matrixTransform(path.getScreenCTM()!);
          return [p.x, p.y];
        })
      );
    await page.mouse.move(points[0][0], points[0][1]);
    await page.mouse.down();
    for (const [x, y] of points.slice(1)) await page.mouse.move(x, y);
    await page.mouse.up();
  }
  await expect(page.getByRole('status')).toContainText(/^Correct.*Drawing quality \d+%/);
  const finish = page.getByRole('button', { name: 'Finish session' });
  expect(await pad.boundingBox()).toEqual(bounds);
  expect(await finish.boundingBox()).toEqual(action);
  await expect(page.locator('.writing-prompt')).toContainText('fire');
  await expect(page.getByRole('heading', { name: '火 fire' })).toBeVisible();
  await expect(page.locator('.details .examples strong').first()).toContainText('火');
  await finish.click();
  await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible();
  expect((await exportFile(page)).reviews).toHaveLength(1);
});

test('Show next stroke and Show answer draw the strokes in order, and a shown answer counts as a miss', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { Math.random = () => 0.999999; });
  const animations = () => page.locator('.pad g path').evaluateAll((paths) => paths.map((path) => {
    const { animationName, animationDelay, animationDuration } = getComputedStyle(path);
    return animationName === 'none' ? null : [animationDelay, animationDuration];
  }));
  const answer = page.getByRole('button', { name: 'Show answer' });
  const strokes = page.locator('.pad path[stroke="#344258"]');
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await page.goto('/#/practice/writing');
  await drawStroke(page);
  await expect(strokes).toHaveCount(1);
  await page.getByRole('button', { name: 'Show next stroke' }).click();
  await expect(page.locator('.pad path[stroke="#aebac5"]')).toHaveCount(1);
  expect(await animations()).toEqual([null, ['0s', '0.6s'], null]);
  await answer.click();
  await expect(strokes).toHaveCount(3);
  expect(await animations()).toEqual([null, ['0s', '0.15s'], ['0.15s', '0.15s']]);
  await expect(page.getByRole('status')).toHaveText('Review this card');
  await expect(page.locator('.writing-pad .meta')).toHaveText('3 strokes');
  await expect(answer).toHaveCount(0);
  await expect(page.getByText(/Writing knowledge for 山/)).toContainText('0%');
  await next.click();
  await expect(page.getByText('Card 2 / 10')).toBeVisible();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await answer.click();
  await expect(next).toBeVisible();
  expect(new Set(await animations())).toEqual(new Set([null]));
  const { reviews } = await exportFile(page);
  expect(reviews).toHaveLength(2);
  for (const review of reviews) {
    expect(review).toMatchObject({ mode: 'writing', correct: false });
    expect(review).not.toHaveProperty('drawingQuality');
  }
});

test('kanji script switches real glyphs while browsing, practising and reviewing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Math.random = () => 0.999999;
  });
  const fontRequests: URL[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (request.resourceType() === 'font' || url.hostname === 'fonts.googleapis.com' ||
        url.pathname.includes('/shuowen-seal-')) fontRequests.push(url);
  });
  await settings(page);
  const style = page.getByRole('combobox', { name: 'Kanji script' });
  await expect(style).toHaveValue('normal');
  await page.evaluate(async () => { await document.fonts.ready; });
  expect(fontRequests).toHaveLength(0);
  await style.selectOption('seal');
  await page.reload();
  await expect(style).toHaveValue('seal');

  // Ask Chromium which font supplied the glyph. A CSS family name alone also matches fallback.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  async function renderedFonts(selector: string) {
    await page.locator(selector).waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const { root } = await cdp.send('DOM.getDocument');
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    return fonts.filter((f) => f.glyphCount > 0).map((f) => f.familyName);
  }
  await expect.poll(() => renderedFonts('.style-sample')).toContain('Shuowen Seal');
  expect(fontRequests.some((url) => url.hostname === 'cdn.jsdelivr.net')).toBe(true);
  expect(fontRequests.some((url) => url.hostname === 'fonts.googleapis.com')).toBe(false);
  await page.goto('/#/desk');
  await expect(style).toHaveValue('seal');
  await style.selectOption('mincho');
  await expect.poll(() => renderedFonts('.library-preview a:first-child .tile-glyph')).toContainEqual(expect.stringMatching(/^Noto Serif JP\b/));
  expect(fontRequests.some((url) => url.hostname === 'fonts.googleapis.com')).toBe(true);
  expect(fontRequests.some((url) => url.hostname === 'fonts.gstatic.com')).toBe(true);
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.getByRole('link', { name: 'Browse library' }).click();
  const search = page.getByRole('textbox', { name: 'Search kanji' });
  await search.fill('山');
  await expect.poll(() => renderedFonts('.library-grid a:first-child .tile-glyph')).toContainEqual(expect.stringMatching(/^Noto Serif JP\b/));
  await style.selectOption('seal');
  await expect(search).toHaveValue('山');
  await expect.poll(() => renderedFonts('.library-grid a:first-child .tile-glyph')).toContain('Shuowen Seal');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/#/practice/recognition');
  await expect(page.locator('.prompt-kanji')).toHaveText('山');
  await expect.poll(() => renderedFonts('.prompt-kanji')).toContain('Shuowen Seal');
  await style.selectOption('mincho');
  await expect.poll(() => renderedFonts('.prompt-kanji')).toContainEqual(expect.stringMatching(/^Noto Serif JP\b/));
  await expect(page.locator('.prompt-kanji')).toHaveText('山');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.choices button').filter({ hasText: 'mountain' }).click();
  await style.selectOption('seal');
  await expect(page.getByRole('status')).toHaveText('Correct');
  await expect.poll(() => renderedFonts('.entry-title [lang="ja"]')).toContain('Shuowen Seal');
  await expect(page.getByText('A seal form is unavailable', { exact: false })).toHaveCount(0);
  expect(await renderedFonts('.details .readings > div:first-child p')).not.toContain('Shuowen Seal');
  await style.selectOption('normal');
  await expect.poll(() => renderedFonts('.entry-title [lang="ja"]')).not.toContain('Shuowen Seal');
  await expect(page.getByRole('status')).toHaveText('Correct');
  await page.getByRole('button', { name: 'Next card' }).click();
  await expect(page.getByText('Card 2 / 10')).toBeVisible();

  await page.goto('/#/kanji/峠');
  await style.selectOption('seal');
  await expect(page.getByRole('note')).toContainText('A seal form is unavailable');
  expect(await renderedFonts('h1 [lang="ja"]')).not.toContain('Shuowen Seal');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const file = await exportFile(page);
  expect(file.settings.kanjiStyle).toBe('seal');
  expect(file.reviews).toHaveLength(1);
  await style.selectOption('mincho');
  await page.reload();
  await expect(style).toHaveValue('mincho');
  expect((await exportFile(page)).settings.kanjiStyle).toBe('mincho');
});

test('practice lists select school and JLPT levels and share editable custom lists across modes', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/#/practice/reading');
  const index: Kanji[] = await (await page.request.get('/data/index.json')).json();
  const prompt = page.locator('.prompt-kanji');
  const studyList = page.getByRole('combobox', { name: 'Study list', exact: true });
  await page.getByLabel('School grade').selectOption('6');
  const promptText = await prompt.innerText();
  expect(index.find((k) => k.char === promptText)?.grade).toEqual(6);
  await studyList.selectOption('jlpt');
  for (const n of [5, 4, 3, 2, 1]) {
    await page.getByLabel('Estimated JLPT level').selectOption(String(n));
    const char = await prompt.innerText();
    expect(index.find((k) => k.char === char)?.jlpt).toBe(n);
  }
  await studyList.selectOption('custom');
  await page.getByLabel('List name').fill('Mountains');
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('山X');
  await page.getByRole('button', { name: 'Save list' }).click();
  await expect(page.getByRole('alert')).toContainText('X');
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('山、山');
  await page.getByRole('button', { name: 'Save list' }).click();
  await expect(prompt).toHaveText('山');
  await expect(page.locator('.choices button')).toHaveCount(4);
  await page.getByRole('group', { name: 'Practice modes' }).getByRole('link', { name: 'Writing', exact: true }).click();
  await expect(page.locator('.writing-prompt')).toContainText('mountain');
  await expect(page.getByLabel('Kanji writing pad')).toBeVisible();
  await page.getByRole('button', { name: 'New list' }).click();
  await page.getByLabel('List name').fill('Water');
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('水');
  await page.getByRole('button', { name: 'Save list' }).click();
  await page.getByRole('group', { name: 'Practice modes' }).getByRole('link', { name: 'Recognition', exact: true }).click();
  await page.reload();
  await expect(prompt).toHaveText('水');
  await page.getByLabel('Saved list').selectOption('Mountains');
  await expect(prompt).toHaveText('山');
  await page.getByRole('button', { name: 'Edit list' }).click();
  await page.getByLabel('List name').fill('Forest');
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('森');
  await page.getByRole('button', { name: 'Save list' }).click();
  await expect(prompt).toHaveText('森');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const file = await exportFile(page);
  expect(file.settings.customList).toBe('Forest');
  expect(file.settings.customLists).toEqual([{ name: 'Forest', kanji: '森' }, { name: 'Water', kanji: '水' }]);
});

test('repetition sorts previously solved cards by skill and All applies the recognition cutoff in every mode', async ({ page }) => {
  await settings(page);
  await page.evaluate(async () => {
    const request = indexedDB.open('kanji-studio', 1);
    await new Promise<void>((resolve, reject) => {
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('reviews', 'readwrite');
        let id = 0;
        function add(text: string, mode: string, correct: number, attempts: number, language = 'en') {
          for (let i = 0; i < attempts; i++) {
            tx.objectStore('reviews').put({ id: String(++id), date: '2026-01-01', text, mode, language, correct: i < correct });
          }
        }
        add('日', 'recognition', 7, 10);
        add('一', 'recognition', 2, 3);
        add('国', 'recognition', 0, 2);
        add('一', 'recognition', 4, 4, 'fr');
        add('国', 'reading', 1, 1);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
      request.onerror = () => reject(request.error);
    });
  });
  await page.goto('/#/practice/recognition');
  await page.reload();
  const list = page.getByRole('combobox', { name: 'Study list', exact: true });
  const prompt = page.locator('.prompt-kanji');
  await list.selectOption('all');
  await expect(prompt).toHaveText('一');
  await page.getByRole('group', { name: 'Practice modes' }).getByRole('link', { name: 'Reading', exact: true }).click();
  await expect(prompt).toHaveText('一');
  await page.getByRole('group', { name: 'Practice modes' }).getByRole('link', { name: 'Writing', exact: true }).click();
  await expect(page.locator('.writing-prompt')).toContainText('one');
  await list.selectOption('repetition');
  await expect(page.getByText(/Answer a card correctly in this mode/)).toBeVisible();
  await page.getByRole('group', { name: 'Practice modes' }).getByRole('link', { name: 'Reading', exact: true }).click();
  await expect(prompt).toHaveText('国');
  await page.getByRole('group', { name: 'Practice modes' }).getByRole('link', { name: 'Recognition', exact: true }).click();
  await expect(page.getByText('Card 1 / 2')).toBeVisible();
  await expect(prompt).toHaveText('一');
  await page.locator('.choices button').filter({ has: page.getByText('one', { exact: true }) }).click();
  await page.getByRole('button', { name: 'Next card' }).click();
  await expect(prompt).toHaveText('日');
  await list.selectOption('all');
  await expect(prompt).toHaveText('国');
  await page.locator('.choices button').filter({ has: page.getByText('country', { exact: true }) }).click();
  await expect(page.locator('.entry-title')).toContainText('国');
  await page.getByRole('button', { name: 'Next card' }).click();
  await expect(prompt).toHaveText('会');
});

test('compound lists use word frequency and support kanji-based custom membership', async ({ page }) => {
  await settings(page);
  await page.getByLabel('Recognition prompts').selectOption('words');
  await page.goto('/#/practice/recognition');
  const list = page.getByRole('combobox', { name: 'Study list', exact: true });
  await list.selectOption('all');
  const prompt = page.locator('.prompt-kanji');
  await expect(prompt).toHaveText('彼女');
  const index: Kanji[] = await (await page.request.get('/data/index.json')).json();
  await list.selectOption('jlpt');
  await page.getByLabel('Estimated JLPT level').selectOption('3');
  const compound = await prompt.innerText();
  expect(Math.min(...[...compound].map((c) => index.find((k) => k.char === c)?.jlpt ?? 0))).toBe(3);
  await list.selectOption('custom');
  await page.getByLabel('List name').fill('Time');
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('時間');
  await page.getByRole('button', { name: 'Save list' }).click();
  const text = await prompt.innerText();
  expect([...text]).toHaveLength(2);
  expect([...text].every((c) => '時間'.includes(c))).toBe(true);
});

test('compound recognition considers alternate entries for the same spelling', async ({ page }) => {
  // Shuffle 博士 ahead of 医師, whose first meaning is also a meaning of 博士.
  await page.addInitScript(() => { Math.random = () => 0; });
  await settings(page);
  await page.getByLabel('Recognition prompts').selectOption('words');
  await page.getByRole('combobox', { name: 'Study list', exact: true }).selectOption('custom');
  await page.getByLabel('List name').fill('Professions');
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('博士医師');
  await page.getByRole('button', { name: 'Save list' }).click();
  await page.goto('/#/practice/recognition');
  await expect(page.locator('.prompt-kanji')).toHaveText('博士');
  const choices = page.locator('.choices button span');
  await expect(choices).toHaveCount(4);
  expect(await choices.allTextContents()).not.toContain('doctor');
  await page.getByText('expert', { exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Correct');
});

test('library search matches readings across kana scripts and dictionary punctuation', async ({ page }) => {
  await page.goto('/#/library');
  const search = page.getByRole('textbox', { name: 'Search kanji' });
  const eat = page.locator('.library-grid a[href$="食"]');
  for (const query of ['た.べる', 'ショク', 'eat', 'たべる', 'タベル', 'ﾀﾍﾞﾙ', 'しょく']) {
    await search.fill(query);
    await expect(eat).toHaveCount(1);
  }
  await search.fill('たべる');
  await page.getByLabel('Filter by school grade').selectOption('1');
  await expect(eat).toHaveCount(0);
  await search.fill('・');
  await expect(page.locator('.library-grid a')).toHaveCount(0);
});

test('changing Kanji script keeps answer choices on the current card', async ({ page }) => {
  for (const mode of ['recognition', 'reading']) {
    await page.goto('/#/practice/' + mode);
    await page.getByRole('combobox', { name: 'Study list', exact: true }).selectOption('school');
    await page.evaluate(() => { Math.random = () => 0.999999; });
    await page.getByLabel('School grade').selectOption('2');
    const choices = page.locator('.choices button span');
    await expect(choices).toHaveCount(4);
    const before = await choices.allTextContents();
    const prompt = await page.locator('.prompt-kanji').innerText();
    // Make any second shuffle deterministic and different from the first.
    await page.evaluate(() => { Math.random = () => 0; });
    await page.getByLabel('Kanji script').selectOption('seal');
    await expect(page.locator('.prompt-kanji')).toHaveText(prompt);
    expect(await choices.allTextContents()).toEqual(before);
    await page.getByLabel('Kanji script').selectOption('normal');
    await page.getByLabel('School grade').selectOption('1');
  }
});

test('changing the language at the top keeps the practice session and the drawn strokes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { Math.random = () => 0.999999; });
  await page.goto('/#/desk');
  const language = page.getByLabel('Language for meanings');
  await language.selectOption('fr');
  const mountain = page.locator('.library-preview a').first();
  await expect(mountain).toContainText('Montagne');
  await page.reload();
  await expect(language).toHaveValue('fr');
  await expect(mountain).toContainText('Montagne');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const library: Kanji[] = await (await page.request.get('/data/index.json')).json();
  const choices = page.locator('.choices button span');
  const prompt = page.locator('.prompt-kanji');
  const switchTo = async (code: string) => {
    // Any second shuffle would differ from the first.
    await page.evaluate(() => { Math.random = () => 0; });
    await language.selectOption(code);
  };
  await page.goto('/#/practice/recognition');
  await choices.first().click();
  await page.getByRole('button', { name: 'Next card' }).click();
  await expect(page.getByText('Card 2 / 10')).toBeVisible();
  const text = await prompt.innerText();
  const { meanings } = library.find((k) => k.char === text)!;
  const place = (await choices.allTextContents()).indexOf(meanings.fr![0]);
  expect(place).toBeGreaterThanOrEqual(0);
  await switchTo('de');
  await expect(choices.nth(place)).toHaveText(meanings.de![0]);
  await expect(prompt).toHaveText(text);
  await expect(page.getByText('Card 2 / 10')).toBeVisible();

  await page.goto('/#/practice/reading');
  const readings = await choices.allTextContents();
  await switchTo('fr');
  await expect(language).toHaveValue('fr');
  expect(await choices.allTextContents()).toEqual(readings);

  await page.goto('/#/practice/writing');
  const clue = page.locator('.writing-prompt strong');
  const before = await clue.innerText();
  await drawStroke(page);
  const progress = page.locator('.writing-pad .meta');
  await expect(progress).toContainText('Stroke 2 of');
  await switchTo('ru');
  await expect(clue).not.toHaveText(before);
  await expect(clue.locator('span')).toHaveAttribute('lang', 'ru');
  await expect(progress).toContainText('Stroke 2 of');
  await expect(page.locator('.pad path[stroke="#344258"]')).toHaveCount(1);
  const { reviews } = await exportFile(page);
  expect(reviews.map((r) => r.language)).toEqual(['fr']);
});

for (const action of ['Delete list', 'Save list']) {
  test(action + ' targets the original list after a tab switch', async ({ page, context }) => {
    await settings(page);
    await page.getByRole('combobox', { name: 'Study list', exact: true }).selectOption('custom');
    const mountain = { name: 'Mountain', kanji: '山' };
    const river = { name: 'River', kanji: '川' };
    for (const list of [mountain, river]) {
      if (list === river) await page.getByRole('button', { name: 'New list' }).click();
      await page.getByLabel('List name').fill(list.name);
      await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill(list.kanji);
      await page.getByRole('button', { name: 'Save list' }).click();
    }
    const other = await context.newPage();
    await settings(other);
    async function switchTabs() {
      await other.getByLabel('Saved list').selectOption('Mountain');
      // An unrelated preference lets us wait for the focus refresh in the editing tab.
      await other.getByLabel('Reading answers').selectOption('type');
      await other.reload();
      await expect(other.getByLabel('Reading answers')).toHaveValue('type');
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await expect(page.getByLabel('Reading answers')).toHaveValue('type');
    }
    await page.reload();
    await page.getByRole('button', { name: 'Edit list' }).click();
    await page.getByLabel('List name').fill('Stream');
    await switchTabs();
    await page.getByRole('button', { name: action }).click();
    await page.reload();
    const lists = (await exportFile(page)).settings.customLists;
    const stream = { name: 'Stream', kanji: '川' };
    if (action === 'Delete list') {
      expect(lists).toEqual([mountain]);
    } else {
      expect(lists).toEqual([mountain, stream]);
    }
  });
}

test('a changed custom list keeps the draft and blocks stale writes', async ({ page, context }) => {
  await settings(page);
  await page.getByRole('combobox', { name: 'Study list', exact: true }).selectOption('custom');
  await page.getByLabel('List name').fill('River');
  await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill('川');
  await page.getByRole('button', { name: 'Save list' }).click();
  await page.getByRole('button', { name: 'Edit list' }).click();
  await page.getByLabel('List name').fill('Stream');
  const other = await context.newPage();
  await settings(other);
  await other.getByRole('button', { name: 'Edit list' }).click();
  await other.getByRole('textbox', { name: 'Kanji', exact: true }).fill('川水');
  await other.getByRole('button', { name: 'Save list' }).click();
  await expect(other.getByRole('button', { name: 'Edit list' })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('alert')).toContainText('changed in another tab');
  await expect(page.getByLabel('List name')).toHaveValue('Stream');
  await expect(page.getByRole('button', { name: 'Save list' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Delete list' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect((await exportFile(page)).settings.customLists).toEqual([{ name: 'River', kanji: '川水' }]);
});

for (const [lang, char, clue, example] of [
  ['ru', '康', 'здоровье', '健康'],
  ['th', '昭', 'สมัยโชวะ', '昭和'],
]) {
  test('practice clues and full dictionary examples for ' + char, async ({ page }) => {
    await settings(page);
    await page.getByLabel('Language for meanings').selectOption(lang);
    await page.goto('/#/practice/recognition');
    await page.getByRole('combobox', { name: 'Study list', exact: true }).selectOption('custom');
    await page.getByLabel('List name').fill('Examples');
    await page.getByRole('textbox', { name: 'Kanji', exact: true }).fill(char);
    await page.getByRole('button', { name: 'Save list' }).click();
    await expect(page.locator('.prompt-kanji')).toHaveText(char);
    const choices = page.locator('.choices button span[lang="' + lang + '"]');
    await expect(choices).toHaveCount(4);
    await expect(choices.filter({ hasText: char })).toHaveCount(0);
    await choices.filter({ hasText: clue }).click();
    await expect(page.getByRole('status')).toHaveText('Correct');
    await expect(page.locator('.entry-title')).toContainText(example);
    await page.goto('/#/practice/writing');
    const prompt = page.locator('.writing-prompt strong [lang="' + lang + '"]');
    await expect(prompt).toHaveText(clue);
    await page.goto('/#/kanji/' + char);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(example);
  });
}

for (const mode of ['reading', 'writing']) {
  test('Practice again in All follows popularity through the last ' + mode + ' card', async ({ page }) => {
    // Eleven real entries leave one card after the first full session.
    const order = '日一国会人年大十二本中';
    await page.route((url) => url.pathname === '/data/index.json', async (route) => {
      const library: Kanji[] = await (await route.fetch()).json();
      await route.fulfill({ json: library.filter((k) => order.includes(k.char)) });
    });
    await page.goto('/#/practice/' + mode);
    await page.getByRole('combobox', { name: 'Study list', exact: true }).selectOption('all');
    const prompt = mode === 'reading' ? page.locator('.prompt-kanji') : page.locator('.writing-prompt strong');
    await expect(prompt).toContainText(mode === 'reading' ? '日' : 'day');
    async function finishCard(char: string, last: boolean) {
      if (mode === 'reading') {
        await page.locator('.choices button').first().click();
      } else {
        // Trace every model path directly, allowing the pad to accept each stroke before the next.
        await page.getByLabel('Kanji writing pad').evaluate(async (svg) => {
          for (const path of svg.querySelectorAll<SVGPathElement>('path[stroke="transparent"]')) {
            const matrix = path.getScreenCTM()!;
            for (let i = 0; i <= 32; i++) {
              const { x, y } = path.getPointAtLength(path.getTotalLength() * i / 32).matrixTransform(matrix);
              const event = i === 0 ? 'pointerdown' : i === 32 ? 'pointerup' : 'pointermove';
              svg.dispatchEvent(new PointerEvent(event, { bubbles: true, pointerId: 1, clientX: x, clientY: y }));
            }
            await new Promise(requestAnimationFrame);
          }
        });
      }
      await expect(page.locator('.entry-title')).toContainText(char);
      const name = last ? 'Finish session' : mode === 'reading' ? 'Next card' : 'Next';
      await page.getByRole('button', { name, exact: true }).click();
    }
    for (let i = 0; i < 10; i++) await finishCard(order[i], i === 9);
    const again = page.getByRole('button', { name: 'Practice again' });
    await again.click();
    await expect(page.getByText('Card 1 / 1', { exact: true })).toBeVisible();
    await expect(prompt).toContainText(mode === 'reading' ? '中' : 'middle');
    await finishCard('中', true);
    await again.click();
    await expect(page.getByText('Card 1 / 10', { exact: true })).toBeVisible();
    await expect(prompt).toContainText(mode === 'reading' ? '日' : 'day');
  });
}
