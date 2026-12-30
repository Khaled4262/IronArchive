import type { Page } from '@playwright/test';
import { expect, paste, savedSessions, test } from './helpers';

/** Browser tests for the bugs in AUDIT.md, by their number there. */
const count = (page: Page, table: string) =>
  page.evaluate(
    (name) =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('gym-tracker');
        open.onsuccess = () => {
          const all = open.result.transaction(name).objectStore(name).count();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result);
          };
        };
      }),
    table,
  );
/** Every write after this fails, as on a full disk. */
const fillDisk = (page: Page) =>
  page.evaluate(() => {
    const full = () => {
      throw new DOMException('Disk full', 'QuotaExceededError');
    };
    IDBObjectStore.prototype.put = full;
    IDBObjectStore.prototype.add = full;
  });

test('A03: a double click saves once', async ({ page }) => {
  await paste(page, 'Dec 20\nDips x5');
  await page.getByRole('button', { name: /^Import 1/ }).dblclick();
  await page.getByText('Imported 1 session').waitFor();
  expect(await savedSessions(page)).toHaveLength(1);

  await page.getByRole('button', { name: 'Unlogged workout' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).dblclick();
  await page.getByText('Workout added').waitFor();
  expect(await savedSessions(page)).toHaveLength(2);

  await page.goto('/#/measurements');
  await page.getByLabel('Left arm, new measurement in inches').fill('16');
  await page.getByRole('button', { name: /^Save/ }).dblclick();
  await page.getByText('Measurement saved').waitFor();
  expect(await count(page, 'measurements')).toBe(1);

  await page.goto('/#/');
  await page.getByRole('textbox', { name: 'Weight' }).fill('200');
  await page.getByRole('button', { name: 'Weigh-in', exact: true }).dblclick({ delay: 60 });
  await page.getByText('Weigh-in added').waitFor();
  expect(await count(page, 'bodyweight')).toBe(1);

  await paste(page, 'Dec 21\nZorp 40lb x5');
  await page.getByRole('button', { name: 'Other exercise' }).click();
  const before = await count(page, 'exercises');
  await page.getByRole('button', { name: /^New exercise/ }).click();
  await page.getByRole('button', { name: 'Create', exact: true }).dblclick();
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toHaveCount(0);
  expect(await count(page, 'exercises')).toBe(before + 1);
});

test('A08: a save that fails says so', async ({ page }) => {
  await paste(page, 'Dec 20\nDips x5');
  await expect(page.getByRole('button', { name: /^Import 1/ })).toBeVisible();
  await fillDisk(page);
  await page.getByRole('button', { name: /^Import 1/ }).click();
  await expect(page.getByRole('status')).toContainText('nothing was saved');
  // It can be tried again.
  await expect(page.getByRole('button', { name: /^Import 1/ })).toBeEnabled();

  await page.goto('/#/');
  await page.getByRole('textbox', { name: 'Weight' }).fill('200');
  await page.getByRole('button', { name: 'Weigh-in', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('nothing was saved');
});

test('A10: the date follows the day in an app left open, unless one was picked', async ({ page }) => {
  await page.goto('/#/');
  const date = page.getByRole('button', { name: /^Date:/ });
  await expect(date).toContainText('Today, Dec 23');
  await page.clock.fastForward('14:00:00');
  await expect(date).toContainText('Today, Dec 24');
  await page.goto('/#/measurements');
  await expect(page.getByRole('button', { name: /^Measured on/ })).toContainText('Dec 24');
});

test('A04: a damaged backup can be merged and the app still opens', async ({ page }) => {
  const at = '2026-12-01T00:00:00Z';
  const file = {
    version: 6,
    exportedAt: at,
    exercises: [{ id: 'x', name: 'Broken', createdAt: at, updatedAt: at }],
    sessions: [
      { id: 's', date: '2026-12-01', title: { a: 1 }, entries: [{ sets: [{ tags: [], load: 5, reps: 5 }] }] },
      { id: 't', date: '2026-12-01', entries: [{ exerciseId: 'x', sets: [{ tags: [], load: 5, reps: 5 }] }] },
    ],
  };
  await page.goto('/#/settings');
  await page.getByLabel(/^Choose a notes file/).setInputFiles({
    name: 'damaged.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await page.getByRole('button', { name: 'Merge', exact: true }).click();
  await page.getByText('Data merged').waitFor();
  for (const [path, title] of [
    ['', 'Home'],
    ['sessions', 'Sessions'],
    ['lifts', 'Exercises'],
    ['recap', 'Year Recap'],
  ]) {
    await page.goto(`/#/${path}`);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  }
});
