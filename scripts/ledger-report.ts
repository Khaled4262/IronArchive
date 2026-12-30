import { readFileSync } from 'node:fs';
import { SEED_EXERCISES } from '../src/domain/library';
import { parseLedger } from '../src/domain/parse';
import type { ReviewCode } from '../src/domain/types';

/** Usage: npm run ledger:report -- [file] [last date to include, YYYY-MM-DD] */
const [file = 'data/lifting_ledger.txt', until = '9999-12-31'] = process.argv.slice(2);
const result = parseLedger(readFileSync(file, 'utf8'), { exercises: SEED_EXERCISES });
const sessions = result.sessions.filter((s) => s.date <= until);
const names = new Map(SEED_EXERCISES.map((e) => [e.id, e.name]));

const rows = sessions.flatMap((s) =>
  s.entries.flatMap((e) =>
    e.sets.map((set) => ({
      date: s.date,
      line: result.lineOf[set.id],
      exercise: names.get(e.exerciseId),
      set,
    })),
  ),
);
const lines = new Set(rows.map((r) => r.line));
const flagged = rows.filter((r) => r.set.review);
const flaggedLines = new Set(flagged.map((r) => r.line));
const codes = new Map<ReviewCode, number>();
for (const r of flagged) for (const f of r.set.review!) codes.set(f.code, (codes.get(f.code) ?? 0) + 1);

const share = (n: number) => `${((100 * n) / lines.size).toFixed(1)}%`;
console.log(`Sessions parsed:      ${sessions.length}`);
console.log(`  with sets:          ${sessions.filter((s) => s.entries.length).length}`);
console.log(`  placeholders:       ${sessions.filter((s) => s.isPlaceholder).length}`);
console.log(`Set lines:            ${lines.size}`);
console.log(`Sets stored:          ${rows.length}`);
console.log(
  `Lines with no question: ${lines.size - flaggedLines.size} (${share(lines.size - flaggedLines.size)})`,
);
console.log(`Lines with a question:  ${flaggedLines.size} (${share(flaggedLines.size)})`);
console.log(`Incomplete sets kept: ${rows.filter((r) => r.set.incomplete).length}`);
console.log(`Failed attempts kept: ${rows.filter((r) => r.set.setType === 'failedAttempt').length}`);
console.log(`Lines not parsed:     ${result.unresolved.length}`);
console.log('\nQuestions by kind:');
for (const [code, n] of [...codes].sort((a, b) => b[1] - a[1])) console.log(`  ${code.padEnd(12)} ${n}`);
if (result.unresolved.length) {
  console.log('\nLines not parsed:');
  for (const u of result.unresolved) console.log(`  line ${u.line}: ${u.text} (${u.reason})`);
}
console.log('\nEvery line with a question:');
for (const r of flagged) {
  const why = r.set.review!.map((f) => f.message).join(' ');
  console.log(`  ${r.date} line ${r.line}: ${r.set.rawText!.split('\n')[0]} -> ${r.exercise}. ${why}`);
}
