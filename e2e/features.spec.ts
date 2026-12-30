import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Exercise } from '../src/domain/types';
import { expect, loadSeed, paste, savedSessions, test } from './helpers';

/** The parts of the app that no other browser test goes through. */
const exercise = (page: Page, id: string, change?: object) =>
  page.evaluate(
    ([key, patch]) =>
      new Promise<Exercise>((resolve) => {
        const open = indexedDB.open('gym-tracker');
        open.onsuccess = () => {
          const store = open.result.transaction('exercises', 'readwrite').objectStore('exercises');
          store.get(key as string).onsuccess = (e) => {
            const found = (e.target as IDBRequest<Exercise>).result;
            if (patch) store.put({ ...found, ...(patch as object) });
            store.transaction.oncomplete = () => {
              open.result.close();
              resolve(found);
            };
          };
        };
      }),
    [id, change] as const,
  );

test('an exercise can be renamed, given names, changed, archived and merged', async ({ page }) => {
  await loadSeed(page);
  // An address that is not there goes to Home.
  await page.goto('/#/nowhere');
  await expect(page).toHaveURL(/#\/$/);
  await page.goto('/#/lifts');
  await page.getByLabel('Search exercises').fill('flies');
  await expect(page.locator('main').getByRole('link')).toHaveCount(1);
  await page.goto('/#/lifts/ex_chest_fly');
  await page.getByRole('link', { name: 'Edit exercise' }).click();
  const sheet = page.getByRole('dialog', { name: 'Flies' });
  await sheet.getByRole('textbox', { name: 'Name', exact: true }).fill('Dips');
  await expect(sheet.getByText('Dips already uses this name.')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Rename' })).toBeDisabled();
  await sheet.getByRole('textbox', { name: 'Name', exact: true }).fill('Pec deck');
  await sheet.getByRole('button', { name: 'Rename' }).click();
  await expect.poll(async () => (await exercise(page, 'ex_chest_fly')).name).toBe('Pec deck');
  expect((await exercise(page, 'ex_chest_fly')).aliases).toContain('Flies');

  const deck = page.getByRole('dialog', { name: 'Pec deck' });
  await deck.getByRole('textbox', { name: 'Add a name' }).fill('Butterfly');
  await deck.getByRole('button', { name: 'Add', exact: true }).first().click();
  await expect(deck.getByRole('button', { name: 'Remove name Butterfly' })).toBeVisible();
  await deck.getByRole('button', { name: 'Remove name Butterfly' }).click();
  await expect(deck.getByRole('button', { name: 'Remove name Butterfly' })).toHaveCount(0);
  await deck.getByRole('group', { name: 'Triceps' }).getByRole('button', { name: 'Assists' }).click();
  await expect.poll(async () => (await exercise(page, 'ex_chest_fly')).secondaryMuscles).toContain('triceps');
  await deck.getByRole('group', { name: 'Triceps' }).getByRole('button', { name: 'No' }).click();
  await deck.getByRole('group', { name: 'Default unit' }).getByRole('button', { name: 'kg' }).click();
  await deck.getByRole('textbox', { name: 'Step (kg)' }).fill('2.5');
  await deck.getByRole('textbox', { name: 'Step (kg)' }).blur();
  await deck.getByRole('textbox', { name: 'Add a variation' }).fill('Seated');
  await deck.getByRole('button', { name: 'Add', exact: true }).last().click();
  await expect
    .poll(() => exercise(page, 'ex_chest_fly'))
    .toMatchObject({
      defaultUnit: 'kg',
      loadIncrement: 2.5,
      separateTags: expect.arrayContaining(['seated']),
    });
  await deck.getByRole('button', { name: 'Archive' }).click();
  await expect(deck.getByRole('button', { name: 'Unarchive' })).toBeVisible();
  await deck.getByRole('button', { name: 'Unarchive' }).click();

  const sets = async (id: string) =>
    (await savedSessions(page)).flatMap((s) =>
      s.entries.filter((e) => e.exerciseId === id).flatMap((e) => e.sets),
    ).length;
  const all = (await sets('ex_chest_fly')) + (await sets('ex_dips'));
  await deck.getByRole('button', { name: 'Merge into…' }).click();
  await page.getByLabel('Search by name').fill('dips');
  await page.getByRole('button', { name: /^Dips/ }).click();
  await page.getByRole('button', { name: 'Hold to merge' }).click({ delay: 1200 });
  await expect(page.getByText('Merged')).toBeVisible();
  expect([await sets('ex_chest_fly'), await sets('ex_dips')]).toEqual([0, all]);
});

test('sessions are filtered, searched, titled, noted, deleted and brought back', async ({ page }) => {
  await loadSeed(page);
  await page.goto('/#/sessions');
  const rows = page.locator('main').getByRole('link');
  await expect(rows).toHaveCount(82);
  await page.getByRole('button', { name: 'Legs', exact: true }).click();
  await expect(rows.first()).toContainText('Dec 22');
  expect(await rows.count()).toBeLessThan(40);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByLabel('Search date, exercise or note').fill('dec 21');
  await expect(rows).toHaveCount(1);
  await rows.first().click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('textbox', { name: 'Title' }).fill('Arms, light');
  await page.getByRole('textbox', { name: 'Note' }).fill('Slept badly');
  await page.getByRole('textbox', { name: 'Note' }).blur();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('article')).toContainText('Arms, light');
  await expect(page.getByRole('article')).toContainText('Slept badly');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Delete session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Session deleted')).toBeVisible();
  await expect.poll(async () => (await savedSessions(page)).length).toBe(81);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await savedSessions(page)).length).toBe(82);
});

test('an unlogged workout shows in Year Recap, and other years are empty', async ({ page }) => {
  await page.goto('/#/recap');
  await page.getByRole('button', { name: 'Unlogged workout' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('1 not logged')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show 2027' })).toBeDisabled();
  await page.getByRole('button', { name: 'Show 2025' }).click();
  await expect(page.getByRole('heading', { name: 'Sets in 2025' })).toBeVisible();
  await expect(page.getByText('1 not logged')).toHaveCount(0);
});

test('theme, units and time zone are kept', async ({ page }) => {
  await loadSeed(page);
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.getByRole('group', { name: 'Show lifts in' }).getByRole('button', { name: 'lb' }).click();
  await page.getByRole('button', { name: /^Time zone/ }).click();
  await page.getByRole('dialog').getByRole('textbox').or(page.getByRole('searchbox')).first().fill('Tokyo');
  await page.getByText('Asia/Tokyo').click();
  // Shown once it is saved.
  await expect(page.getByRole('button', { name: /^Time zone/ })).toContainText('Asia/Tokyo');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: /^Time zone/ })).toContainText('Asia/Tokyo');
  await page.goto('/#/lifts/ex_leg_press');
  await expect(page.locator('main')).toContainText('352.7 lb × 6');
  // It is the next day there already.
  await page.goto('/#/');
  await expect(page.getByRole('button', { name: /^Date:/ })).toContainText('Dec 24');
});

test('a screen that cannot open still gives the data, and that file brings it back', async ({ page }) => {
  await loadSeed(page);
  const before = await savedSessions(page);
  await exercise(page, 'ex_dips', { aliases: null });
  await page.goto('/#/lifts');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'This screen failed to open' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a backup' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('gym-tracker-backup.json');
  const buffer = readFileSync(await file.path());

  await page.evaluate(
    () => new Promise((done) => (indexedDB.deleteDatabase('gym-tracker').onsuccess = done)),
  );
  await page.goto('/#/settings');
  await page.reload();
  await page
    .getByLabel(/^Choose a notes file/)
    .setInputFiles({ name: 'gym-tracker-backup.json', mimeType: 'application/json', buffer });
  await page.getByRole('button', { name: 'Merge', exact: true }).click();
  await expect(page.getByText('Data merged')).toBeVisible();
  expect(await savedSessions(page)).toEqual(before);
  await page.goto('/#/lifts');
  await expect(page.getByRole('heading', { name: 'Trained' })).toBeVisible();
});

test('a line can be corrected or left out before the import', async ({ page }) => {
  await paste(page, 'Dec 20\nBench press 100lb x5\nDips x9');
  await page.getByRole('button', { name: /Bench press 100lb x5/ }).click();
  const line = page.getByRole('dialog', { name: 'Line 2' });
  await line.getByRole('textbox', { name: 'Reps' }).fill('7');
  await line.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: /Dips x9/ }).click();
  await page.getByRole('button', { name: 'Leave this line out' }).click();
  await page.getByRole('button', { name: 'Import 1 session, 1 set' }).click();
  await expect(page.getByText('Imported 1 session')).toBeVisible();
  const [saved] = await savedSessions(page);
  expect(saved.entries.flatMap((e) => e.sets.map((s) => s.reps))).toEqual([7]);
});

test('the lift on the graph is picked on Home and kept, and its page has both graphs', async ({ page }) => {
  await loadSeed(page);
  await page.goto('/#/');
  const lift = page.getByRole('button', { name: /^Lift on the graph/ });
  await lift.click();
  await page.getByRole('dialog').getByText('Leg press', { exact: true }).click();
  await expect(lift).toContainText('Leg press');
  await page.reload();
  await expect(lift).toContainText('Leg press');
  await expect(page.getByLabel('Chosen lift')).toContainText('160 kg × 6');
  await page.goto('/#/lifts/ex_leg_press');
  for (const name of ['Estimated 1RM', 'Top set']) {
    const pick = page.getByRole('group', { name: 'Graph' }).getByRole('button', { name });
    await pick.click();
    await expect(pick).toHaveAttribute('aria-pressed', 'true');
  }
});
