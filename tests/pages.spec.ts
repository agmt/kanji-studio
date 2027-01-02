import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { preview } from 'vite';

test('the site omits build metadata and credits only published corrections', () => {
  const name = 'word_meaning_corrections.json';
  const source = 'content/wiktionary/' + name;
  const data = 'dist/data/';
  const corrections: Record<string, unknown[]> = existsSync(source) ? JSON.parse(readFileSync(source, 'utf8')) : {};
  const active = Object.values(corrections).flat().length > 0;
  expect(existsSync(data + '.stamp')).toBe(false);
  expect(existsSync(data + name)).toBe(active);
  expect(readFileSync(data + 'ATTRIBUTION.md', 'utf8').includes('](' + name + ')')).toBe(active);
  if (active) expect(readFileSync(data + name, 'utf8')).toBe(readFileSync(source, 'utf8'));
});

test('a pull request preview keeps its progress apart from the published site', async ({ page }) => {
  const site = 'http://pages.test/kanji-studio/';
  await page.route(site + '**', (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/kanji-studio\/(pr-\d+\/)?/, '');
    return route.fulfill({ path: 'dist/' + (path || 'index.html') });
  });
  const language = page.getByLabel('Language for meanings');
  await page.goto(site);
  await language.selectOption('fr');
  await page.goto(site + 'pr-2/');
  await expect(language).toHaveValue('en');
  await language.selectOption('de');
  await page.goto(site + 'pr-31/');
  await expect(language).toHaveValue('en');
  await page.goto(site + 'pr-2/');
  await expect(language).toHaveValue('de');
  await page.goto(site);
  await expect(language).toHaveValue('fr');
});

test('GitHub Pages keeps deep links, writing practice and source downloads under the project path', async ({ page }) => {
  const base = '/kanji-studio/';
  const server = await preview({ base, preview: { host: '127.0.0.1', port: 0 } });
  try {
    const address = server.httpServer.address();
    if (!address || typeof address === 'string') throw new Error('Expected a local TCP port');
    const origin = 'http://127.0.0.1:' + address.port;
    const outsideProject: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.origin === origin && !url.pathname.startsWith(base)) outsideProject.push(url.pathname);
    });

    await page.goto(origin + base + '#/kanji/山');
    await expect(page.getByRole('heading', { name: 'Example words' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('山');
    await page.getByRole('link', { name: 'Writing', exact: true }).click();
    await expect(page.getByLabel('Kanji writing pad')).toBeVisible();
    await page.getByLabel('Kanji writing pad').click();
    await expect(page.getByText(/Try that stroke again/)).toBeVisible();
    await page.getByRole('link', { name: 'Data sources' }).click();
    const downloads = [
      ['Download kanji meanings (TSV)', 'data/wikipedia-kanji.tsv'],
      ['Wiktionary headword credits', 'data/wiktionary-headwords.tsv'],
      ['Download source credits and terms', 'data/ATTRIBUTION.md'],
      ['Software and font licences', 'THIRD_PARTY_NOTICES.txt'],
    ];
    for (const [name, path] of downloads) {
      const link = page.getByRole('link', { name, exact: true });
      const url = new URL(await link.evaluate((a: HTMLAnchorElement) => a.href));
      expect(url.origin + url.pathname).toBe(origin + base + path);
      const response = await page.request.get(url.href);
      expect(response.ok()).toBe(true);
      expect((await response.body()).equals(readFileSync('dist/' + path))).toBe(true);
    }
    expect(outsideProject).toEqual([]);
  } finally {
    await server.close();
  }
});
