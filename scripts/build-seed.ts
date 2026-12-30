import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { readGithealth } from '../src/domain/locked';
import { buildSeed, type PersonalData } from '../src/domain/seed';

/** Usage: npm run seed -- [githealth backup.json]. Writes a backup file to import in the app. */
const OUT = 'seed/gym-tracker-seed.json';
const at = new Date().toISOString();
const personal = JSON.parse(readFileSync('data/personal.json', 'utf8')) as PersonalData;
const { backup, result } = buildSeed(readFileSync('data/lifting ledger 2026.md', 'utf8'), personal, at);
const legacy = process.argv[2];
if (legacy) {
  const read = readGithealth(JSON.parse(readFileSync(legacy, 'utf8')));
  if (!read) throw new Error(`${legacy} is not a version 1 locked-day backup`);
  backup.lockedDays = read.days.map((date) => ({
    id: date,
    date,
    locked: true,
    createdAt: at,
    updatedAt: at,
  }));
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(backup));
const open = backup.sessions.flatMap((s) => s.entries.flatMap((e) => e.sets)).filter((s) => s.review).length;
console.log(`${OUT}: ${backup.sessions.length} sessions, ${open} sets with an open question,`);
console.log(
  `${backup.bodyweight.length} weigh-ins, ${backup.lockedDays.length} locked days, ${result.unresolved.length} unparsed lines`,
);
