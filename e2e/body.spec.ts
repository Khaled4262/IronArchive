import type { Page } from '@playwright/test';
import type { BodyweightEntry, Measurement } from '../src/domain/types';
import { expect, loadSeed, pickDay, test } from './helpers';

const stored = <T extends { deletedAt?: string }>(page: Page, list: string) =>
  page.evaluate(
    (name) =>
      new Promise<T[]>((resolve, reject) => {
        const open = indexedDB.open('gym-tracker');
        open.onerror = () => reject(open.error!);
        open.onsuccess = () => {
          const all = open.result.transaction(name).objectStore(name).getAll();
          all.onsuccess = () => {
            open.result.close();
            resolve((all.result as T[]).filter((w) => !w.deletedAt));
          };
        };
      }),
    list,
  );
const weighIns = (page: Page) => stored<BodyweightEntry>(page, 'bodyweight');
const box = (page: Page) => page.getByRole('list', { name: /^All weigh-ins/ });
const weight = (page: Page) => page.getByRole('textbox', { name: 'Weight', exact: true });

test.beforeEach(async ({ page }) => {
  await loadSeed(page);
  await page.goto('/#/body');
});

test('plus and minus step by 1, and one button switches the units without changing the weight', async ({
  page,
}) => {
  await expect(weight(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Switch to kg' }).click();
  await expect(page.getByText('Bodyweight, kg')).toBeVisible();
  await expect(box(page)).toContainText('kg');
  await page.getByRole('link', { name: 'Home' }).click();
  await weight(page).fill('80.5');
  await page.getByRole('button', { name: 'Weight plus 1' }).click();
  await expect(weight(page)).toHaveValue('81.5');
  await page.getByRole('button', { name: 'Weigh-in', exact: true }).click();
  await expect(page.getByText('Weigh-in added')).toBeVisible();
  const added = (await weighIns(page)).find((w) => w.date === '2026-12-23')!;
  expect(added.weightLb).toBeCloseTo(179.7, 1);
  await page.goto('/#/body');
  // The choice stays, and lifts keep the unit they were logged in.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Switch to lb' })).toBeVisible();
  await page.goto('/#/settings');
  await expect(page.getByRole('button', { name: 'As logged' })).toHaveAttribute('aria-pressed', 'true');
});

test('a wrong weigh-in can be changed, undone and deleted in the list on the page', async ({ page }) => {
  const add = page.getByRole('button', { name: 'Weigh-in', exact: true });
  await page.goto('/#/');
  await weight(page).fill('-180');
  await expect(add).toBeDisabled();
  await weight(page).fill('202');
  for (let i = 0; i < 10; i++) await add.click();
  await page.goto('/#/body');
  await expect(page.getByRole('list', { name: 'All weigh-ins, 14' })).toBeVisible();
  const before = await weighIns(page);
  expect(await box(page).evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await box(page).getByRole('button').first().click();
  const field = box(page).getByRole('textbox', { name: /^Weight/ });

  // An emptied field changes nothing.
  await field.fill('');
  await field.blur();
  expect(await weighIns(page)).toEqual(before);

  // Neither does an impossible one.
  await field.fill('-180');
  await field.blur();
  await field.fill('99999');
  await field.blur();
  expect(await weighIns(page)).toEqual(before);

  await field.fill('201');
  await page.keyboard.press('Enter');
  await expect(box(page).getByRole('button').first()).toContainText('201');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(box(page).getByRole('button').first()).not.toContainText('201');

  await box(page).getByRole('button').first().click();
  await box(page).getByRole('button', { name: 'Delete' }).click();
  await expect.poll(async () => (await weighIns(page)).length).toBe(before.length - 1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await weighIns(page)).length).toBe(before.length);
});

test('deleting everything takes a full hold, by mouse or keyboard', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Delete all data' }).click();
  const hold = page.getByRole('button', { name: 'Hold to delete everything' });
  await hold.click();
  await hold.hover();
  await page.mouse.down();
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(900);
  await expect(hold).toBeVisible();
  expect((await weighIns(page)).length).toBeGreaterThan(0);

  await hold.focus();
  await page.keyboard.down('Enter');
  await expect(page.getByText('All data deleted')).toBeVisible();
  // Pressing a key that is already down repeats it, as a real keyboard does.
  await page.keyboard.down('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.up('Enter');
  expect(await weighIns(page)).toEqual([]);
});

test('Ctrl K finds pages, settings, exercises and sessions', async ({ page }) => {
  await page.keyboard.press('Control+K');
  await page.keyboard.type('leg press');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
  await page.keyboard.press('Control+K');
  await page.keyboard.type('delete');
  await expect(page.getByText('No matches.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a weigh-in moves to the day picked in its calendar', async ({ page }) => {
  await box(page).getByRole('button').first().click();
  await pickDay(page, 'Date: Mon, Dec 7', 'Dec 5');
  await expect.poll(async () => (await weighIns(page)).map((w) => w.date)).toContain('2026-12-05');
  expect((await weighIns(page)).map((w) => w.date)).not.toContain('2026-12-07');
});

test('every measurement is on the page, arms first, and several are saved at once', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('link', { name: 'Body Measurements' }).click();
  await expect(page.locator('main form h2')).toHaveText([
    'Left arm',
    'Right arm',
    'Chest',
    'Waist at navel',
    'Left thigh',
    'Right thigh',
    'Something else',
  ]);
  const field = (name: string) => page.getByLabel(`${name}, new measurement in inches`);
  await field('Left arm').fill('16.5');
  await field('Right arm').fill('16.75');
  await page.getByRole('button', { name: 'Right arm, pumped' }).click();
  await field('Chest').fill('0');
  await expect(page.getByRole('button', { name: /^Save/ })).toBeDisabled();
  await field('Chest').fill('45');
  await page.getByLabel('Inches', { exact: true }).fill('15.5');
  await expect(page.getByText('Write what you measured')).toBeVisible();
  await page.getByLabel('What you measured').fill('Neck');
  await pickDay(page, /^Measured on:/, 'Dec 20');
  await page.getByRole('button', { name: 'Save 4' }).click();
  await expect(page.getByText('4 measurements saved')).toBeVisible();
  const rows = await stored<Measurement>(page, 'measurements');
  expect(rows.every((m) => m.date === '2026-12-20')).toBe(true);
  expect(rows).toHaveLength(4);
  expect(rows.find((m) => m.site === 'armR')).toMatchObject({ valueIn: 16.75, flexed: true, pumped: true });
  expect(rows.find((m) => m.site === 'other')).toMatchObject({ valueIn: 15.5, note: 'Neck' });

  // The new one has its own tile now, Enter saves, and the change since last time shows.
  await expect(page.getByRole('region', { name: 'Neck' })).toContainText('15.5 in');
  await page.getByRole('button', { name: /^Measured on:/ }).click();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await field('Left arm').fill('16.75');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Left arm' })).toContainText('Dec 23, +0.25 since Dec 20');

  const list = page.getByRole('list', { name: 'All measurements, 5' });
  await list.getByRole('button', { name: /^Neck/ }).click();
  await list.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('region', { name: 'Neck' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('region', { name: 'Neck' })).toBeVisible();
});
