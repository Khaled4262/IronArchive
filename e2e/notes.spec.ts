import type { Page } from '@playwright/test';
import { expect, loadSeed, paste, savedSessions, test } from './helpers';

const DAY = 'Dec 20\nBench press 100lb x5\nDips x9\n';

test('failed sets stand under Notes in Settings, and count nowhere', async ({ page }) => {
  await page.goto('/#/settings');
  const notes = page.getByRole('region', { name: 'Notes' });
  await expect(notes).toContainText('None so far.');
  await paste(page, 'Dec 20\nDeadlift 150kg x5\nDeadlift 200kg x fail (half way)');
  await page.getByRole('button', { name: 'Import 1 session, 2 sets' }).click();
  await expect(page.getByText('Imported 1 session')).toBeVisible();

  await page.goto('/#/settings');
  await expect(notes).toContainText('Deadlift');
  await expect(notes).toContainText('200 kg');
  await expect(notes).toContainText('half way');
  await expect(notes).not.toContainText('150 kg');
  await notes.getByRole('link', { name: 'Dec 20, 2026' }).click();
  // The line stays in the session it was written in, but is not one of its sets.
  await expect(page.getByRole('article')).toContainText('200 kg, failed');
  await expect(page.getByRole('list', { name: 'Totals' })).toContainText('Sets 1');
  await page.goto('/#/recap');
  await expect(page.locator('dl > div', { hasText: 'Sets' })).toContainText('1');
  await expect(page.getByRole('link', { name: /^Deadlift.*1 sets/ })).toBeVisible();
});

test('a day that is in the text twice is read once, and with a difference one copy is picked', async ({
  page,
}) => {
  await paste(page, `${DAY}\n${DAY}`);
  await expect(
    page.getByText('1 session is in the text twice, line by line. It is read once.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Import 1 session, 2 sets' })).toBeEnabled();

  await paste(page, `${DAY}\n${DAY.replace('x5', 'x6')}`);
  await expect(page.getByRole('button', { name: 'Pick a copy first' })).toBeDisabled();
  await expect(page.getByText(/Copy 2, from line 5\. Only here: Bench press 100 lb × 6/)).toBeVisible();
  const pick = page.getByRole('group', { name: 'Which copy of Dec 20, 2026 to keep' });
  await pick.getByRole('button', { name: 'Both' }).click();
  await expect(page.getByRole('button', { name: 'Import 2 sessions, 4 sets' })).toBeEnabled();
  await pick.getByRole('button', { name: 'Copy 2' }).click();
  await page.getByRole('button', { name: 'Import 1 session, 2 sets' }).click();
  await expect(page.getByText('Imported 1 session')).toBeVisible();
  const [saved] = await savedSessions(page);
  expect(saved.entries[0].sets[0].reps).toBe(6);
});

const isOrange = (page: Page, text: string) =>
  page
    .locator('main .big', { hasText: text })
    .last()
    .evaluate((el) => {
      const box = document.createElement('i');
      box.style.color = 'var(--accent)';
      el.append(box);
      const same = getComputedStyle(box).color === getComputedStyle(el).color;
      box.remove();
      return same;
    });

test('a PR is orange wherever its numbers stand', async ({ page }) => {
  await loadSeed(page);
  await page.goto('/#/sessions');
  await page.getByRole('link', { name: /^Dec 22/ }).click();
  expect(await isOrange(page, '160 kg × 6')).toBe(true);
  expect(await isOrange(page, '145 kg × 9')).toBe(false);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  expect(await isOrange(page, '160 kg × 6')).toBe(true);
  await page.goto('/#/lifts/ex_leg_press');
  expect(await isOrange(page, '160 kg × 6')).toBe(true);
  expect(await isOrange(page, '145 kg × 9')).toBe(false);
  await page.goto('/#/recap');
  await expect(page.getByRole('heading', { name: 'Top 5 Heaviest Lifts' })).toBeVisible();
  expect(await isOrange(page, '160 kg × 6')).toBe(true);
});

test('the heaviest set of an exercise is orange, also if no lighter one came before it', async ({ page }) => {
  await paste(page, 'Dec 1\nBench press 200lb x5\nDec 20\nBench press 200lb x6\nBench press 180lb x8');
  await page.getByRole('button', { name: /^Import 2 sessions/ }).click();
  await expect(page.getByText('Imported 2 sessions')).toBeVisible();
  await page.goto('/#/lifts/ex_flat_barbell_bench');
  await expect(page.getByText('Top set', { exact: true }).first()).toBeVisible();
  const best = page.getByLabel('Graph', { exact: true }).locator('dd').first();
  await expect(best).toContainText('200 lb × 6▲');
  await page.goto('/#/recap');
  await expect(page.getByRole('heading', { name: 'Top 5 Heaviest Lifts' })).toBeVisible();
  expect(await isOrange(page, '200 lb × 6')).toBe(true);
  await page.goto('/#/');
  await expect(page.getByLabel('Chosen lift')).toContainText('200 lb × 6▲');
  expect(await isOrange(page, '200 lb × 6')).toBe(true);
  // In its session it is no new PR, since it beat nothing.
  await page.goto('/#/sessions');
  await page.getByRole('link', { name: /^Dec 20/ }).click();
  await expect(page.getByText('PRs 0')).toBeVisible();
  expect(await isOrange(page, '200 lb × 6')).toBe(false);
});
