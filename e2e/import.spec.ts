import type { Page } from '@playwright/test';
import { emptyBackup } from '../src/domain/backup';
import { expect, LEDGER, lifted, loadSeed, paste, pickDay, savedSessions, test } from './helpers';

const CORRECTED = 'tests/sample/ledger-corrected.md';
const LATE = LEDGER.slice(LEDGER.search(/^Dec 19/m));
const EARLY = LEDGER.slice(0, LEDGER.search(/^Dec 19/m));

test('the ledger imports in full, the late sessions add to it, and a second paste adds nothing', async ({
  page,
}) => {
  await paste(page, EARLY);
  await page.getByRole('button', { name: /^Import 79 sessions/ }).click();
  await expect(page.getByText('Imported 79 sessions')).toBeVisible();

  await paste(page, LATE);
  await page.getByRole('button', { name: /^Import 3 sessions/ }).click();
  await expect(page.getByText('Imported 3 sessions')).toBeVisible();
  const once = await savedSessions(page);
  expect(once).toHaveLength(82);

  await paste(page, LEDGER);
  await expect(page.getByRole('button', { name: 'Nothing new to import' })).toBeDisabled();
  await expect(page.getByText('82 already here')).toBeVisible();
});

test('an answer on the import screen covers every line with that name', async ({ page }) => {
  await paste(page, 'Dec 1\nBlorp press 100lb x5\nBlorp press 90lb x8\n\nDec 3\nBlorp press 105lb x5\n');
  await expect(page.getByText('Which exercise is "Blorp press"?')).toBeVisible();
  await page
    .getByRole('button', { name: /exercise/i })
    .first()
    .click();
  await page.getByLabel('Search by name').fill('belt');
  await page.getByRole('button', { name: /^Belt squat/ }).click();
  await expect(page.getByText('Which exercise is "Blorp press"?')).toHaveCount(0);
  await page.getByRole('button', { name: 'Import 2 sessions, 3 sets' }).click();
  await expect(page.getByText('Imported 2 sessions')).toBeVisible();
  const saved = lifted(await savedSessions(page));
  expect(new Set(saved.flatMap((s) => s.sets.map((x) => x.exercise)))).toEqual(new Set(['ex_belt_squat']));

  // The name is known from now on.
  await paste(page, 'Dec 5\nBlorp press 110lb x5\n');
  await expect(page.getByRole('button', { name: 'Import 1 session, 1 set' })).toBeEnabled();
  await expect(page.getByText('Questions')).toHaveCount(0);
});

test('a backup restores everything into an empty app', async ({ page, browser }) => {
  await loadSeed(page);
  await page.goto('/#/settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Personal Data' }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe('gym-tracker-2026-12-23.md');
  const text = (await import('node:fs')).readFileSync(await saved.path(), 'utf8');
  expect(text).toContain('- Dec 7, 2026: 202 lb, fasted');
  expect(text).toMatch(/### Mon, Dec 21, 2026\n\nShoulder & Arms\n\n- Smith shoulder press: 140 lb × 7/);

  const other = await browser.newContext({ baseURL: 'http://localhost:4174' });
  const empty = await other.newPage();
  await empty.goto('/#/settings');
  await empty
    .getByLabel(/^Choose a notes file/)
    .setInputFiles({ name: saved.suggestedFilename(), mimeType: 'text/markdown', buffer: Buffer.from(text) });
  await empty.getByRole('button', { name: 'Replace', exact: true }).click();
  await empty.getByRole('button', { name: 'Hold to replace' }).click({ delay: 1200 });
  await expect(empty.getByText('Data replaced')).toBeVisible();
  expect(await savedSessions(empty)).toEqual(await savedSessions(page));
  await other.close();
});

test('a broken file changes nothing', async ({ page }) => {
  await loadSeed(page);
  await page.goto('/#/settings');
  await page
    .getByLabel(/^Choose a notes file/)
    .setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.getByRole('alert')).toContainText('Nothing was changed.');
  expect(await savedSessions(page)).toHaveLength(82);
});

test('text pasted on the front page opens the import screen, already read', async ({ page }) => {
  await page.goto('/#/');
  await page.evaluate(() => navigator.clipboard.writeText('Dec 20\nBench press 165lb x9\n'));
  await page.getByRole('heading', { level: 1 }).waitFor({ state: 'attached' });
  await page.keyboard.press('Control+V');
  await page.getByRole('button', { name: 'Import 1 session, 1 set' }).click();
  await expect(page.getByText('Imported 1 session')).toBeVisible();
});

test('a year in one notes file, with no year written, comes in at once', async ({ page }) => {
  await page.goto('/#/settings');
  const year = LEDGER.replace(/^2026$/m, '');
  await page
    .getByLabel(/^Choose a notes file/)
    .setInputFiles({ name: 'gym.txt', mimeType: 'text/plain', buffer: Buffer.from(year) });
  await expect(page.locator('summary', { hasText: 'Jan 2026' })).toContainText('6 sessions');
  await page.getByRole('button', { name: /^Import 82 sessions/ }).click();
  await expect(page.getByText('Imported 82 sessions')).toBeVisible();
  const saved = await savedSessions(page);
  expect(saved.every((s) => s.date >= '2026-01-05' && s.date <= '2026-12-22')).toBe(true);
});

test('dates that clash can be settled all at once', async ({ page }) => {
  await loadSeed(page);
  await paste(page, 'Dec 21\nBench press 165lb x9\n\nDec 22\nBench press 165lb x9\n');
  await expect(page.getByRole('button', { name: 'Nothing new to import' })).toBeDisabled();
  await page
    .getByRole('group', { name: 'What to do with all of them' })
    .getByRole('button', { name: 'Add missing sets' })
    .click();
  await expect(page.getByRole('button', { name: 'Import 2 sessions, 2 sets' })).toBeEnabled();
});

test('files of the wrong kind or size are refused before they are read', async ({ page }) => {
  await page.goto('/#/settings');
  const choose = (name: string, size: number) =>
    page
      .getByLabel(/^Choose a notes file/)
      .setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.alloc(size, 'a') });
  await choose('gym.exe', 10);
  await expect(page.getByRole('alert')).toContainText('Only .txt, .md and .json');
  await page.getByRole('link', { name: 'Settings' }).first().click();
  await choose('gym.txt', 4_000_001);
  await expect(page.getByRole('alert')).toContainText('over 4 MB');
});

test('text pasted again on the import screen replaces the first', async ({ page }) => {
  await page.goto('/#/settings');
  const pasteAll = async (text: string) => {
    await page.evaluate((t) => navigator.clipboard.writeText(t), text);
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('Control+V');
  };
  await pasteAll('Dec 20\nBench press 165lb x9\n');
  await expect(page.getByRole('button', { name: 'Import 1 session, 1 set' })).toBeVisible();
  await pasteAll('Dec 20\nBench press 165lb x9\nBench press 145lb x12\n');
  await expect(page.getByRole('button', { name: 'Import 1 session, 2 sets' })).toBeVisible();
});

const NOTES = {
  name: 'lifting ledger 2026.md',
  mimeType: 'text/markdown',
  buffer: Buffer.from(
    'Rear delt dumbell 45lb x11\r\n\r\nDec 22\r\nLeg press 155kg x9\r\n\r\nDec 23\r\nDips + 15lb x11\r\nDips x17\r\n',
  ),
};

test('a notes file shows its name, and sets above its first date get one from the calendar', async ({
  page,
}) => {
  await page.goto('/#/settings');
  await page.getByLabel(/^Choose a notes file/).setInputFiles(NOTES);
  await expect(page.getByText('lifting ledger 2026.md')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Import 2 sessions, 3 sets' })).toBeEnabled();
  await expect(page.getByText('1 set has no date above it')).toBeVisible();
  await pickDay(page, /^Which day was this/, 'Dec 16');
  await page.getByRole('button', { name: 'Import 3 sessions, 4 sets' }).click();
  await expect(page.getByText('Imported 3 sessions')).toBeVisible();
  expect((await savedSessions(page)).map((s) => s.date).sort()).toEqual([
    '2026-12-16',
    '2026-12-22',
    '2026-12-23',
  ]);
});

test('a file dropped on any page is read, and the app stays open', async ({ page }) => {
  await loadSeed(page);
  await page.goto('/#/sessions');
  const files = await page.evaluateHandle((text) => {
    const data = new DataTransfer();
    data.items.add(new File([text], 'week.md'));
    return data;
  }, 'Rear delt dumbell 40lb x9\n\nDec 19\nDips x17\n');
  await page.getByRole('heading', { level: 1 }).dispatchEvent('drop', { dataTransfer: files });
  await expect(page.getByText('week.md')).toBeVisible();
  await expect(page.getByText('Already saved with Dec 16, 2026')).toBeVisible();
});

test('an added session shows under Sessions', async ({ page }) => {
  await loadSeed(page);
  await paste(page, 'Dec 23\nBench press 165lb x9\nPull ups +15lb x9');
  await page.getByRole('button', { name: 'Import 1 session, 2 sets' }).click();
  await expect(page.getByText('Imported 1 session')).toBeVisible();
  await page.goto('/#/sessions');
  await expect(page.getByRole('link', { name: /^Dec 23/ })).toContainText('Bench press, Pull ups');
});

test('an unclear line is taken off the list, back with Undo, and settled by a corrected import', async ({
  page,
}) => {
  await paste(page, 'Dec 20\nRDL 200 x9\nDips x9\n\nDec 21\nBlorp press 100lb x5');
  await page.getByRole('button', { name: 'Import 2 sessions, 3 sets' }).click();
  await expect(page.getByText('Imported 2 sessions')).toBeVisible();
  await page.goto('/#/questions');
  const cards = page.getByRole('button', { name: /^Remove from the list/ });
  await expect(cards).toHaveCount(2);
  const before = await savedSessions(page);
  await cards.first().click();
  await expect(cards).toHaveCount(1);
  await expect(cards).toBeFocused();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(cards).toHaveCount(2);
  await cards.first().click();
  await expect(cards).toHaveCount(1);
  await cards.first().click();
  await expect(page.getByText('Nothing left on this list.')).toBeVisible();
  expect(lifted(await savedSessions(page))).toEqual(lifted(before));
  await page.reload();
  await expect(page.getByText('Nothing left on this list.')).toBeVisible();

  await paste(page, 'Dec 20\nRDL 200kg x9\nDips x9\n\nDec 21\nBench press 100lb x5');
  await page.getByRole('button', { name: 'Import 2 sessions, 2 sets' }).click();
  await expect(page.getByText('Imported 2 sessions')).toBeVisible();
  const sets = (await savedSessions(page))
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((s) => s.entries.flatMap((e) => e.sets));
  expect(sets.map((x) => [x.rawText, x.review])).toEqual([
    ['RDL 200kg x9', undefined],
    ['Dips x9', undefined],
    ['Bench press 100lb x5', undefined],
  ]);
});

test('the ledger with every line corrected replaces the first one, and leaves no question', async ({
  page,
}) => {
  await loadSeed(page);
  await page.goto('/#/settings');
  await expect(page.getByRole('link', { name: /^Answer unclear/ })).toBeVisible();
  await page.getByLabel(/^Choose a notes file/).setInputFiles(CORRECTED);
  await page
    .getByRole('group', { name: 'What to do with all of them' })
    .getByRole('button', { name: 'Replace' })
    .click();
  await expect(page.getByText('Questions')).toHaveCount(0);
  await page.getByRole('button', { name: /^Import \d+ sessions/ }).click();
  await expect(page.getByText(/^Imported \d+ sessions/)).toBeVisible();

  await page.goto('/#/');
  const journey = page.locator('section', { has: page.getByRole('heading', { name: 'Gym journey' }) });
  await expect(journey.getByRole('listitem')).toHaveText([
    '225 achieved102 kg',
    '315143 kg',
    '405184 kg',
    '440200 kg',
    '550249 kg',
    '660299 kg',
  ]);
  await page.goto('/#/settings');
  await page.getByLabel(/^Choose a notes file/).setInputFiles(CORRECTED);
  await expect(page.getByRole('button', { name: 'Nothing new to import' })).toBeDisabled();
});

const stamps = { createdAt: '2026-12-02T00:00:00Z', updatedAt: '2026-12-02T00:00:00Z' };
const file = (backup: object) => ({
  name: 'export.json',
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(backup)),
});
const onlyWeights = {
  ...emptyBackup('2026-12-02T00:00:00Z'),
  bodyweight: [{ id: 'w', date: '2026-12-03', weightLb: 200, ...stamps }],
  lockedDays: [{ id: '2026-12-01', date: '2026-12-01', locked: true, ...stamps }],
};
const everything = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Record<string, unknown[]>>((resolve, reject) => {
        const open = indexedDB.open('gym-tracker');
        open.onerror = () => reject(open.error!);
        open.onsuccess = () => {
          const out: Record<string, unknown[]> = {};
          const names = [...open.result.objectStoreNames];
          const tx = open.result.transaction(names);
          for (const name of names)
            tx.objectStore(name).getAll().onsuccess = (e) =>
              (out[name] = (e.target as IDBRequest<unknown[]>).result);
          tx.oncomplete = () => {
            open.result.close();
            resolve(out);
          };
        };
      }),
  );
const choose = async (page: Page, backup: object) => {
  await page.goto('/#/settings');
  await page.getByLabel(/^Choose a notes file/).setInputFiles(file(backup));
  await expect(page.getByRole('heading', { name: 'Backup file' })).toBeVisible();
};
const replace = (page: Page) => page.getByRole('button', { name: 'Replace', exact: true });

test('replacing always asks first and shows what goes, also with no sessions', async ({ page }) => {
  await choose(page, onlyWeights);
  await page.getByRole('button', { name: 'Merge', exact: true }).click();
  await expect(page.getByText('Data merged')).toBeVisible();
  const before = await everything(page);

  await choose(page, emptyBackup(''));
  await replace(page).click();
  const dialog = page.getByRole('dialog', { name: 'Replace all data?' });
  await expect(page.getByText('The file has no weigh-ins, so the ones here stay')).toBeAttached();
  await expect(dialog.getByRole('listitem')).toHaveText([/^Exercises\d+$/, 'Day records1']);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await everything(page)).toEqual(before);

  await replace(page).click();
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export Personal Data first' }).click();
  await download;
  await dialog.getByRole('button', { name: 'Hold to replace' }).click({ delay: 1200 });
  await expect(page.getByText('Data replaced')).toBeVisible();
  // The file has no weigh-ins, so the one that was here stays.
  expect(await everything(page)).toMatchObject({ bodyweight: before.bodyweight, lockedDays: [] });
});

test('a file that is not a full export can be merged but not replace anything', async ({ page }) => {
  const { lockedDays: _left, ...part } = onlyWeights;
  await choose(page, part);
  await expect(replace(page)).toBeDisabled();
  await expect(page.getByText('It has no day records.')).toBeVisible();
  await page.getByRole('button', { name: 'Merge', exact: true }).click();
  await expect(page.getByText('Data merged')).toBeVisible();
});

for (const mode of ['Merge', 'Replace'])
  test(`${mode} that fails halfway changes nothing and says so`, async ({ page }) => {
    await loadSeed(page);
    const before = await everything(page);
    await choose(page, { ...onlyWeights, goals: [{ id: 'g', ...stamps }] });
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'goals') throw new DOMException('Disk full', 'QuotaExceededError');
        return put.apply(this, args);
      };
    });
    await page.getByRole('button', { name: mode, exact: true }).click();
    if (mode === 'Replace')
      await page.getByRole('button', { name: 'Hold to replace' }).click({ delay: 1200 });
    await expect(page.getByRole('alert')).toHaveText('The file could not be saved. Nothing was changed.');
    await expect(page.getByText(/^Data (merged|replaced)/)).toHaveCount(0);
    await page.reload();
    await page.getByRole('heading', { level: 1 }).waitFor();
    expect(await everything(page)).toEqual(before);
  });
