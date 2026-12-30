# Architecture

One React app, no server. All data sits in IndexedDB on the device.

```
data/, seed/     your own ledger and starting values (not in the repository or the built app)
.claude/gym.md   the rules for counting sets, read by the app
scripts/         ledger report and seed builder, run with Node
src/domain/      pure functions: parser, PRs, calculations, backup format
src/data/        Dexie database, and the repo that does every write
src/ui/          screens and components, and the React data hook (data.tsx)
tests/           Vitest: parser, import, PRs, calculations, storage. sample/ is a made-up year of notes
e2e/             Playwright, at phone and laptop size
serve.mjs        serves the built app on localhost:4173, with no dependencies
```

- `src/domain` never imports React, Dexie or the browser, so the same code runs in the app, in the
  scripts and in tests.
- A session is stored as one record that holds its exercises and sets. Saving a set is one atomic
  write, and a crash cannot leave half a session.
- Sessions come in as text only. `useAddSession` reads pasted text or a file and opens the import screen
  with the result. `SessionEditor` and `SetPanel` correct a session that is already saved.
- `components.tsx` holds every shared control. `DateField` and `Select` open in `Popover`, so no page uses
  a date picker or list of the browser. `Shell.tsx` holds the list of pages for the side bar, the phone
  tabs and the search.
- PRs, volume and trends are never stored. They are worked out from the full history each time it
  changes, so an edit to an old set moves every later PR.
- Every write goes through `src/data/repo.ts`, which stamps `updatedAt` and turns deletes into
  `deletedAt`. A sync adapter could be added there. None exists now.

`serve.mjs` also hands out `.claude/gym.md`. `useGymRules` reads it and `domain/gymRules.ts` works out which
exercises change.

## Text in, sessions out

`parseLedger(text)` in `parse.ts` reads line by line. `dateLines.ts` finds the dates and their years. For each other line
`readLine.ts` pulls out the parts with a clear shape
(distance, bodyweight, failure, left/right reps, reps, stack, load), then treats the words that are left as
the exercise name plus tags. `buildSet.ts` then lets the exercise decide what the numbers mean: a dumbbell load is per
hand, a dip load is added weight. `bareUnits.ts` questions numbers with no unit that do not fit the rest.

`copies.ts` takes out days that are in one text twice. `importPlan.ts` compares what is left with the saved sessions and
works out what each one becomes. Nothing is written until Import is pressed, and then in one transaction.

Anything uncertain is stored with a `review` list on the set. The import screen and the "Unclear
ledger lines" screen both show those lists. Corrections on the import screen are kept by line number and
the text is parsed again, so there is one code path.

A merged backup goes through `twins.ts`: it finds the days that are here under another id, for `planMerge` in `repo.ts`.

## Stored shape

`src/domain/types.ts` is the schema. `src/domain/backup.ts` holds the backup version and one
migration per version bump. `mend.ts` gives damaged records safe values. `libraryUpdate.ts` brings an older exercise library up to date for both. `src/data/db.ts` holds the matching IndexedDB versions.
`src/ui/exportFile.ts` puts a backup in a Markdown file and takes it out again.
