import { expect, test as base, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Session, SetEntry } from '../src/domain/types';
import { buildSeed, type PersonalData } from '../src/domain/seed';

/** A made-up year of notes. */
export const LEDGER = readFileSync('tests/sample/ledger.txt', 'utf8');

/** Freezes the start date, so "today" is the day after the last ledger session. Time still runs. */
export const NOW = '2026-12-23T15:00:00Z';
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.install({ time: NOW });
    await use(page);
  },
});
export { expect };

export function seedFile() {
  const personal = JSON.parse(readFileSync('tests/sample/personal.json', 'utf8')) as PersonalData;
  const { backup } = buildSeed(LEDGER, personal, '2026-12-22T12:00:00Z');
  return { name: 'seed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) };
}

export async function loadSeed(page: Page) {
  await page.goto('/#/settings');
  await page.getByLabel(/^Choose a notes file/).setInputFiles(seedFile());
  await page.getByRole('button', { name: 'Merge', exact: true }).click();
  await page.getByText('Data merged').waitFor();
}

export async function paste(page: Page, text: string) {
  await page.goto('/#/settings');
  await page.getByLabel(/paste your sessions/).fill(text);
  await page.getByRole('button', { name: 'Preview' }).click();
}

/** Picks a day of the shown month in the app's own calendar, such as "Dec 16". */
export async function pickDay(page: Page, field: string | RegExp, day: string) {
  await page.getByRole('button', { name: field }).click();
  await page
    .getByRole('dialog', { name: /^Calendar/ })
    .getByRole('button', { name: new RegExp(`, ${day},`) })
    .click();
  await expect(page.getByRole('dialog', { name: /^Calendar/ })).toHaveCount(0);
}

/** Every saved session, straight from the browser database. */
export const savedSessions = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Session[]>((resolve, reject) => {
        const open = indexedDB.open('gym-tracker');
        open.onerror = () => reject(open.error!);
        open.onsuccess = () => {
          const all = open.result.transaction('sessions').objectStore('sessions').getAll();
          all.onerror = () => reject(all.error!);
          all.onsuccess = () => {
            open.result.close();
            resolve((all.result as Session[]).filter((s) => !s.deletedAt));
          };
        };
      }),
  );

/** What was lifted, without ids, times and the original line. */
export const lifted = (sessions: Session[]) =>
  sessions
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => ({
      date: s.date,
      title: s.title,
      sets: s.entries.flatMap((e) =>
        e.sets.map((x: SetEntry) => {
          const { id, order, rawText, review, ...values } = x;
          void [id, order, rawText, review];
          return { exercise: e.exerciseId, ...values };
        }),
      ),
    }));
