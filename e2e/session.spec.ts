import type { Page } from '@playwright/test';
import type { Session } from '../src/domain/types';
import { expect, loadSeed, pickDay, savedSessions, seedFile, test } from './helpers';

const saved = async (page: Page, date: string) => (await savedSessions(page)).find((s) => s.date === date)!;
const panel = (page: Page) => page.getByRole('form', { name: 'Current set' });
const edit = async (page: Page, day: string) => {
  await loadSeed(page);
  await page.goto('/#/sessions');
  await page.getByRole('link', { name: new RegExp(`^${day}`) }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
};

test.describe('on a laptop', () => {
  test.use({ hasTouch: false, viewport: { width: 1440, height: 900 } });
  test('a saved set is corrected with the keyboard alone', async ({ page }) => {
    await edit(page, 'Dec 22');
    const press = page.getByRole('region', { name: 'Leg press' });
    await press.getByRole('button', { name: /^Set 1,/ }).focus();
    await page.keyboard.press('Enter');
    await expect(panel(page).getByRole('textbox', { name: 'Weight', exact: true })).toBeFocused();
    await page.keyboard.type('300');
    await page.keyboard.press('Enter');
    await expect(panel(page)).toHaveCount(0);
    await expect(press.getByRole('button', { name: /^Set 1,/ })).toContainText('300');
    expect((await saved(page, '2026-12-22')).entries[0].sets[0].load).toBe(300);
  });
});

test('a PR mark and an edit, and the session on paper', async ({ page }) => {
  await edit(page, 'Dec 21');
  const press = page.getByRole('region', { name: 'Smith shoulder press' });
  const first = press.getByRole('button', { name: /^Set 1,/ });
  await first.click();
  await expect(first).not.toContainText('PR');
  await page.getByRole('button', { name: 'Reps plus 1' }).click();
  await expect(first).toContainText('× 8');
  await expect(first).not.toContainText('PR');
  await page.getByRole('button', { name: 'Reps minus 1' }).click();
  // The heaviest before this was 150. As heavy is not a PR, heavier is. Two fast presses both count.
  await page.getByRole('button', { name: 'Weight plus 5' }).dblclick();
  await expect(first).toContainText('150');
  await expect(first).not.toContainText('PR');
  await page.getByRole('button', { name: 'Weight plus 5' }).click();
  await expect(first).toContainText('PR');
  await page.getByRole('button', { name: 'Weight minus 5' }).click();
  await expect(first).not.toContainText('PR');
  await page.getByRole('button', { name: 'Weight minus 5' }).dblclick();
  await expect(first).toContainText('140');

  await press.getByRole('button', { name: /^Set 2,/ }).click();
  await page.getByRole('button', { name: 'Reps plus 1' }).click();
  await panel(page).getByRole('button', { name: 'Done' }).click();
  await expect.poll(async () => (await saved(page, '2026-12-21')).entries[0].sets[1].reps).toBe(9);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByText(/^Edit history/)).toBeVisible();

  await page.getByRole('button', { name: 'Done', exact: true }).click();
  const paper = page.getByRole('article');
  await expect(paper.getByRole('heading', { level: 1 })).toHaveText('Mon, Dec 21');
  await expect(paper.locator('h1 + p')).toHaveText('Shoulder & Arms');
  await expect(paper.getByRole('list', { name: 'Totals' }).getByRole('listitem')).toHaveText([
    /Sets \d+$/,
    /Volume [\d,]+ lb$/,
    /PRs \d+$/,
  ]);
  await expect(paper.getByRole('heading', { level: 2 }).first()).toHaveText('Smith shoulder press');
  await expect(paper).toContainText('130 lb × 9');
  await expect(page.getByRole('button', { name: 'Send as text' })).toHaveCount(0);
});

test('an old drop set can still be corrected, and new ones are not offered', async ({ page }) => {
  await edit(page, 'Dec 2 ');
  const press = page.getByRole('region', { name: 'Smith shoulder press' });
  await press.getByRole('button', { name: /^Set 1,/ }).click();
  await expect(page.getByRole('button', { name: 'Drop', exact: true })).toHaveCount(0);
  await page
    .getByRole('radio', { name: /^Drop 130/ })
    .or(page.getByRole('button', { name: /^Drop 130/ }))
    .click();
  await expect(page.getByRole('textbox', { name: 'Drop weight' })).toHaveValue('130');
  await page.getByRole('button', { name: 'Reps plus 1' }).click();
  const sets = async () => (await saved(page, '2026-12-02')).entries.flatMap((e) => e.sets);
  await expect
    .poll(async () => (await sets()).filter((x) => x.segments).map((x) => x.segments![0].reps))
    .toContain(6);
  await page.getByRole('button', { name: 'Remove drop' }).click();
  await expect(page.getByRole('textbox', { name: 'Drop weight' })).toHaveCount(0);
});

test('an exercise can be swapped, a set added and deleted, and a deleted set can come back', async ({
  page,
}) => {
  await edit(page, 'Dec 19');
  await page.getByRole('button', { name: 'Change Bench press' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Lat pulldown/ })
    .click();
  await expect(page.getByRole('region', { name: 'Bench press' })).toHaveCount(0);
  const lat = page.getByRole('region', { name: 'Lat pulldown' });
  const sets = lat.getByRole('button', { name: /^Set / });
  const count = await sets.count();
  await lat.getByRole('button', { name: 'Add a set of Lat pulldown' }).click();
  await expect(sets).toHaveCount(count + 1);
  await page.getByRole('button', { name: 'Delete set' }).click();
  await expect(sets).toHaveCount(count);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(sets).toHaveCount(count + 1);
});

test('dates are picked in the calendar, also inside a dialog and with the arrow keys', async ({ page }) => {
  await loadSeed(page);
  await page.goto('/#/sessions');
  await page.getByRole('button', { name: 'Unlogged workout' }).click();
  await pickDay(page, /^Date:/, 'Dec 20');
  await expect(page.getByRole('dialog', { name: 'Add unlogged workout' })).toBeVisible();
  await page.getByRole('button', { name: /^Date:/ }).click();
  await expect(page.getByRole('button', { name: /, Dec 24, 2026/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /, Dec 22, 2026, has an entry/ })).toBeVisible();
  // Escape closes the calendar and leaves the dialog open.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Add unlogged workout' })).toBeVisible();
  await page.getByRole('button', { name: /^Date:/ }).click();
  await expect(page.getByRole('button', { name: /, Dec 20, 2026/ })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /^Date:/ })).toContainText('Sat, Dec 12');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect.poll(async () => (await saved(page, '2026-12-12'))?.isPlaceholder).toBe(true);
});

test('sessions started in the old set-by-set logging keep what was logged', async ({ page }) => {
  const file = seedFile();
  const backup = JSON.parse(file.buffer.toString()) as { sessions: Session[] };
  const [from] = backup.sessions.slice(-1);
  const old = (id: string, date: string, logged: number): Session => ({
    ...structuredClone(from),
    id,
    date,
    source: 'app',
    entries: structuredClone(from.entries.slice(0, 1)).map((e) => ({
      ...e,
      id: `${id}e`,
      sets: e.sets.map((s, i) => ({ ...s, id: `${id}${i}`, ...(i >= logged && { ghost: true }) })),
    })),
  });
  backup.sessions.push(old('part', '2026-12-20', 1), old('none', '2026-12-18', 0));
  await page.goto('/#/settings');
  await page
    .getByLabel(/^Choose a notes file/)
    .setInputFiles({ ...file, buffer: Buffer.from(JSON.stringify(backup)) });
  await page.getByRole('button', { name: 'Merge', exact: true }).click();
  await page.getByText('Data merged').waitFor();
  await page.goto('/#/sessions');
  await expect(page.getByRole('link', { name: /^Dec 18/ })).toHaveCount(0);
  await page.getByRole('link', { name: /^Dec 20/ }).click();
  await expect(page.locator('main').getByText('160 kg × 6')).toHaveCount(1);
  // Nothing is thrown away: the suggestions are still stored.
  expect(await savedSessions(page)).toHaveLength(84);
});
