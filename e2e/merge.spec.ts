import type { Page } from '@playwright/test';
import { emptyBackup } from '../src/domain/backup';
import { parseLedger } from '../src/domain/parse';
import { SEED_EXERCISES } from '../src/domain/library';
import { expect, paste, savedSessions, test } from './helpers';

const DAYS = 'Dec 19\nBench press 100lb x5\nDips x9\nDec 20\nLeg press 200lb x5\nCalves 100lb x9\n';
const at = '2026-12-20T00:00:00.000Z';

/** A backup with these notes under other ids than the app has. */
const choose = async (page: Page, notes: string, weightLb: number) => {
  const { sessions } = parseLedger(notes, { exercises: SEED_EXERCISES, defaultYear: 2026 });
  const backup = {
    ...emptyBackup(at),
    sessions: sessions.map((s, i) => ({ ...s, id: `file${i}`, createdAt: at, updatedAt: at })),
    bodyweight: [{ id: 'w', date: '2026-12-23', weightLb, fasted: true, createdAt: at, updatedAt: at }],
  };
  await page.goto('/#/settings');
  await page.getByLabel(/^Choose a notes file/).setInputFiles({
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.getByRole('heading', { name: 'Backup file' })).toBeVisible();
};

test('a backup with days that are here under other ids asks only about the ones that differ', async ({
  page,
}) => {
  await paste(page, DAYS);
  await page.getByRole('button', { name: 'Import 2 sessions, 4 sets' }).click();
  await expect(page.getByText('Imported 2 sessions')).toBeVisible();
  await page.goto('/#/');
  await page.getByRole('textbox', { name: 'Weight' }).fill('200');
  await page.getByRole('button', { name: 'Weigh-in', exact: true }).click();
  await expect(page.getByRole('status')).toBeVisible();

  await choose(page, DAYS.replace('100lb x5', '100lb x6'), 199);
  await expect(page.getByText('1 record of the file is already here, saved another time.')).toBeVisible();
  const merge = page.getByRole('button', { name: 'Merge', exact: true });
  await expect(page.getByRole('button', { name: 'Pick first' })).toBeDisabled();
  await expect(page.getByText('In the file: 2 sets. Only in this one: Bench press 100 lb × 6')).toBeVisible();
  const day = page.getByRole('group', { name: 'Which Session of Dec 19, 2026 to keep' });
  await day.getByRole('button', { name: 'The one in the file' }).click();
  await expect(merge).toHaveCount(0);
  const weight = page.getByRole('group', { name: 'Which Weigh-in of Dec 23, 2026 to keep' });
  await weight.getByRole('button', { name: 'The one here' }).click();
  await merge.click();
  await expect(page.getByText('Data merged')).toBeVisible();

  const saved = await savedSessions(page);
  expect(saved.map((s) => s.date).sort()).toEqual(['2026-12-19', '2026-12-20']);
  expect(saved.find((s) => s.date === '2026-12-19')!.entries[0].sets[0].reps).toBe(6);
  await page.goto('/#/body');
  await expect(page.getByText('200 lb').first()).toBeVisible();
  await expect(page.getByText('199 lb')).toHaveCount(0);

  // One choice for all of them.
  await choose(page, DAYS.replace('x5', 'x7').replace('200lb x5', '200lb x8'), 198);
  await page
    .getByRole('group', { name: 'Which one to keep of all of them' })
    .getByRole('button', { name: 'The one here' })
    .click();
  await merge.click();
  await expect(page.getByText('Data merged')).toBeVisible();
  expect(await savedSessions(page)).toHaveLength(2);
});

test.describe('on a computer in another time zone', () => {
  test.use({ timezoneId: 'Asia/Tokyo' });
  test('a new app starts in that zone, and a zone that was picked stays', async ({ page }) => {
    // 15:00 UTC on Dec 23 is already Dec 24 in Tokyo.
    await page.goto('/#/');
    await expect(page.getByRole('button', { name: /^Date:/ })).toContainText('Today, Dec 24');
    const zone = () =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            const open = indexedDB.open('gym-tracker');
            open.onsuccess = () => {
              const row = open.result.transaction('settings').objectStore('settings').get('settings');
              row.onsuccess = () => {
                open.result.close();
                resolve(row.result?.value.timeZone);
              };
            };
          }),
      );
    await expect.poll(zone).toBe('Asia/Tokyo');
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const open = indexedDB.open('gym-tracker');
          open.onsuccess = () => {
            const tx = open.result.transaction('settings', 'readwrite');
            const store = tx.objectStore('settings');
            const row = store.get('settings');
            row.onsuccess = () =>
              store.put({ ...row.result, value: { ...row.result.value, timeZone: 'Europe/Paris' } });
            tx.oncomplete = () => {
              open.result.close();
              resolve();
            };
          };
        }),
    );
    await page.reload();
    await expect(page.getByRole('button', { name: /^Date:/ })).toContainText('Today, Dec 23');
    expect(await zone()).toBe('Europe/Paris');
  });
});
