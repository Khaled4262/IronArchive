import AxeBuilder from '@axe-core/playwright';
import { expect, loadSeed, paste, test } from './helpers';

const PAGES = [
  '/',
  '/body',
  '/measurements',
  '/sessions',
  '/lifts',
  '/lifts/ex_leg_press',
  '/lifts?edit=ex_leg_press',
  '/recap',
  '/questions',
  '/settings',
];

for (const theme of ['Dark', 'Light'])
  test(`pages fit 360 px, have no accessibility errors and no page errors, ${theme}`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    // Contrast is measured on what stays on screen, not in the middle of a fade.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 360, height: 780 });
    await loadSeed(page);
    await page.goto('/#/settings');
    await page.getByRole('button', { name: theme, exact: true }).click();
    const check = async (where: string) => {
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect.soft(wide, `${where} is wider than the screen`).toBeLessThanOrEqual(0);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect
        .soft(
          violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 200)} ${v.nodes[0].failureSummary}`),
          where,
        )
        .toEqual([]);
    };
    for (const path of PAGES) {
      await page.goto(`/#${path}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await check(path);
      // Nothing opens a control that belongs to the browser or Windows.
      await expect
        .soft(
          page.locator(
            'select, input:not([type=text], [type=search], [type=checkbox], [type=file], [inputmode])',
          ),
        )
        .toHaveCount(0);
    }
    await page.goto('/#/body');
    await page
      .getByRole('list', { name: /^All weigh-ins/ })
      .getByRole('button')
      .first()
      .click();
    await check('editing a weigh-in');
    await page.getByRole('button', { name: /^Date: / }).click();
    await check('calendar');
    await page.getByRole('button', { name: /choose a month$/ }).click();
    await check('calendar, months');
    await page.keyboard.press('Escape');
    await page.goto('/#/measurements');
    await page.getByLabel(/^Left arm, new/).fill('16.5');
    await check('a measurement to save');
    await page.keyboard.press('Control+K');
    await check('search');
    await page.keyboard.press('Escape');
    await page.goto('/#/sessions');
    await page.getByRole('link', { name: /^Dec 22/ }).click();
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
    await check('past session');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page
      .getByRole('button', { name: /^Set 1,/ })
      .first()
      .click();
    await check('editing a past session');
    await page.getByRole('button', { name: 'Note', exact: true }).click();
    await check('a set and its note');
    await page.getByRole('form', { name: 'Current set' }).getByRole('button', { name: 'Done' }).click();
    await page
      .getByRole('button', { name: /^Change / })
      .first()
      .click();
    await check('change an exercise');
    await page.goto('/#/');
    await page.getByRole('button', { name: /^Lift on the graph/ }).click();
    await check('choosing a lift');
    await page.keyboard.press('Escape');
    await paste(page, 'Dec 20\n\nBlorp press 100lb x5');
    await check('import preview');
    expect(errors).toEqual([]);
  });

test('works with no network after the first load, and never calls another server', async ({
  page,
  context,
}) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost:4174|data:|blob:)/.test(r.url())) outside.push(r.url());
  });
  await loadSeed(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await page.goto('/#/');
  await expect(page.getByRole('heading', { name: 'Sets this year' })).toBeVisible();
  await paste(page, 'Dec 23\nBench press 165lb x9');
  await page.getByRole('button', { name: 'Import 1 session, 1 set' }).click();
  await expect(page.getByText('Imported 1 session')).toBeVisible();
  for (const path of ['/body', '/measurements', '/recap', '/settings']) {
    await page.goto(`/#${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  expect(outside).toEqual([]);
});

test('Home lists the sets of 13 muscles, and Exercises counts sets of this year', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByText('No sessions yet.')).toBeVisible();
  await loadSeed(page);
  await page.goto('/#/');
  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Sets this year' }) });
  await expect(card.getByRole('listitem')).toHaveCount(13);
  await expect(card.getByRole('listitem').first()).toContainText('Quads');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(nav.getByRole('link')).toHaveText([
    'Home',
    'Sessions',
    'Exercises',
    'Body Weights',
    'Body Measurements',
    /^Settings/,
    'Year Recap',
  ]);

  await nav.getByRole('link', { name: 'Year Recap' }).click();
  const year = page.locator('section', { has: page.getByRole('heading', { name: 'Sets this year' }) });
  await expect(year.getByRole('heading', { level: 3 })).toHaveCount(13);
  await expect(page.locator('dl dt').first()).toHaveText('Workouts');
  for (const name of ['Top 5 Favorite Lifts', 'Top 5 Heaviest Lifts']) {
    const top = page.locator('section', { has: page.getByRole('heading', { name }) });
    await expect(top.getByRole('listitem')).toHaveCount(5);
  }

  await page.goto('/#/lifts');
  const count = page.getByRole('link', { name: /^Leg press/ });
  const sets = (await count.innerText()).match(/(\d+) sets$/)![1];
  await count.click();
  await expect(page.locator('dl > div').last()).toHaveText(`Sets this year${sets}`);
  const graph = page.getByRole('group', { name: 'Graph' }).getByRole('button');
  await expect(graph).toHaveText(['Top set', 'Estimated 1RM']);

  // In a new year the count starts again, and trained exercises stay under Trained.
  await page.clock.setSystemTime('2027-01-02T15:00:00Z');
  await page.goto('/#/lifts');
  await page.reload();
  await expect(count).toContainText('0 sets');
  await expect(page.getByRole('heading', { name: 'Trained' })).toBeVisible();
});

test('an edit in gym.md reaches the app when it is opened or returned to', async ({ page }) => {
  let rule = 'Quad and Calf';
  await page.route('**/gym.md', (r) =>
    r.fulfill({
      contentType: 'text/markdown; charset=utf-8',
      body: `## Sets for each exercise\n### Forearms\n1. Farmer walk (1 ${rule})`,
    }),
  );
  await page.goto('/#/');
  await expect(page.getByText('gym.md: set rules updated for 1 exercise')).toBeVisible();
  rule = 'Wing';
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText('gym.md: could not read "1. Farmer walk (1 Wing)"')).toBeVisible();
});

test('the rules of gym.md also hold right after all data is deleted', async ({ page }) => {
  await page.route('**/gym.md', (r) =>
    r.fulfill({
      contentType: 'text/markdown; charset=utf-8',
      body: '## Sets for each exercise\n### Forearms\n1. Farmer walk (1 Quad and Calf)',
    }),
  );
  const muscles = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((done) => {
        const open = indexedDB.open('gym-tracker');
        open.onsuccess = () => done(open.result);
      });
      return new Promise<string[]>((done) => {
        const get = db.transaction('exercises').objectStore('exercises').get('ex_farmer_walk');
        get.onsuccess = () => {
          db.close();
          done(get.result?.primaryMuscles);
        };
      });
    });
  await page.goto('/#/settings');
  await expect(page.getByText('gym.md: set rules updated for 1 exercise')).toBeVisible();
  await expect.poll(muscles).toEqual(['quads', 'calves']);
  await page.getByRole('button', { name: 'Delete all data' }).click();
  await page.getByRole('button', { name: 'Hold to delete everything' }).click({ delay: 1300 });
  await expect(page.getByText('All data deleted')).toBeVisible();
  await expect.poll(muscles).toEqual(['quads', 'calves']);
});

test('the server hands out gym.md and no other file outside the app', async ({ request }) => {
  const rules = await request.get('/gym.md');
  expect(rules.headers()['content-type']).toContain('text/markdown');
  expect(await rules.text()).toContain('Sets for each exercise');
  for (const path of ['/..%2f.claude%2fsettings.json', '/.claude/gym.md', '/..%2fpackage.json'])
    expect((await request.get(path)).status()).toBe(404);
});
