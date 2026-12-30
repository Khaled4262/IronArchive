# Audit, Dec 29, 2026

Severity: **P0** loses saved data in normal use, **P1** wrong numbers, lost data in a rarer case, or an app or
repository that does not work, **P2** a bug with a way around it, **P3** small.

Every finding was reproduced with made-up data or traced in the code, unless it says "suspected". Numbers from the
real ledger are left out on purpose, since this file may end up in a public repository.

## Findings

| ID | Sev | Type | Where (before the refactor) | Status |
| --- | --- | --- | --- | --- |
| A01 | P1 | Logic | `src/domain/gymRules.ts` `readGymRules`, `src/ui/useGymRules.ts` | Fixed |
| A02 | P1 | Data | `src/domain/importPlan.ts` `planImport`, `applyPlan` | Fixed |
| A03 | P1 | Software | `src/ui/ImportPage.tsx` and four other screens that save | Fixed |
| A04 | P1 | Security | `src/domain/backup.ts` `readBackup` | Fixed |
| A05 | P1 | Structure | `.gitignore` line 9 | Fixed |
| A06 | P1 | Security | `tests/`, `e2e/`, `README.md` | Fixed |
| A07 | P2 | Software | `serve.mjs` | Fixed |
| A08 | P2 | Software | Every `void repo...` in `src/ui` | Fixed |
| A09 | P2 | Logic | `src/domain/parse.ts` line 812 | Fixed |
| A10 | P2 | Logic | `src/ui/data.tsx`, `WeighIn.tsx`, `BodyMeasurements.tsx` | Fixed |
| A11 | P2 | Logic | `src/domain/importPlan.ts` `planImport` | Fixed |
| A12 | P2 | Logic | `src/domain/strength.ts` `setVolumeLb` | Fixed |
| A13 | P2 | Structure | `.gitignore` line 8 | Fixed |
| A14 | P3 | Logic | `src/domain/recap.ts` | Fixed |
| A15 | P3 | Software | `src/ui/data.tsx` `ready` | Fixed |
| A16 | P3 | Style | `.prettierignore`, `src/data/repo.ts` | Fixed |
| A17 | P3 | Documentation | `README.md`, `docs/ARCHITECTURE.md`, `DECISIONS.md` | Fixed |
| A18 | P3 | Data | `src/domain/importPlan.ts` `applyPlan` | Left as it is |
| A19 | P3 | Logic | `src/domain/sets.ts` `retarget` | Left as it is |
| A20 | P3 | Structure | `src/domain/dates.ts` `weekStart` | Left as it is |
| A21 | P2 | Logic | `src/domain/importPlan.ts` `correct` | Fixed |
| A22 | P2 | Data | `src/data/repo.ts` `planMerge` | Fixed |

### A01. Merging two exercises makes sets per muscle flip back and forth

A merge keeps the old name as another name of the exercise that stays. gym.md then has two lines for that one
exercise. If their rules differ, each line looks like an edit of the other, so every read of gym.md switches the
muscles. A switch also starts the next read, so it keeps going while the app is open. Reproduced with Flies merged into
Dips: triceps went on and off with every read.

**Fix:** one line per exercise. The line with the exercise's own name wins, otherwise the first one.

**Files:** `src/domain/gymRules.ts`. **Test:** `tests/audit.test.ts`.

### A02. Two sessions of one date in one import can overwrite each other

When a day is already saved and the pasted notes hold two other sessions of that day, both are compared with the same
saved session. "Add missing sets" or "Replace" for both writes two records with one id, and only the last is kept. The
message still says two were imported. With two sessions saved on that day, both also went to the first one.

**Fix:** each saved session is given out once while there are enough. If two must share one, the second builds on the
result of the first, so no set is lost.

**Files:** `src/domain/importPlan.ts`. **Test:** `tests/audit.test.ts`.

### A03. A double click saves twice

A double click on Import saves every session twice, so sets and volume double. The same happens with Add in Unlogged
workout and with Save on Body Measurements. Weigh-in and Create, for a new exercise, are written the same way.

**Fix:** one shared guard that ignores a second press while the first is being saved, and the second click of a double
click. Two separate presses still count as two.

**Files:** `src/ui/useOnce.ts` (new), `ImportPage.tsx`, `AddPlaceholder.tsx`, `WeighIn.tsx`, `BodyMeasurements.tsx`,
`ExercisePicker.tsx`. **Test:** `e2e/audit.spec.ts`.

### A04. A damaged backup can be merged and then stops the app from opening

Exercises, and the ids, names and notes inside sessions, are not checked. A file with an exercise without other names,
or a title that is not text, is accepted. After Merge, no page opens any more, also after a reload.

**Fix:** fill in what is missing with a safe value, and leave out what is of the wrong kind. No file that imports today
is refused.

**Files:** `src/domain/mend.ts` (new), `src/domain/backup.ts`. **Tests:** `tests/audit.test.ts`, `e2e/audit.spec.ts`.

### A05. The first commit would silently leave out the database code

`data` without a leading slash also matches `src/data`. `git check-ignore` named that line for `src/data/repo.ts`. A
clone would not build.

**Fix:** `/data` and `/seed`. The rest of the list covers what tools write, `.env` files and exports.

**Files:** `.gitignore`, `.prettierignore`. **Test:** a copy of only the files that git would take was installed, built and
tested on its own, also with Windows line endings. Lint failed on those, so `.prettierrc` now accepts both.

### A06. Tests need personal files, and some hold personal numbers

Ten test files read the real ledger or `personal.json`, so a clone without them cannot run the tests. Two test files
hold real weigh-ins. The GitHub repository is public and still empty.

**Fix:** a made-up ledger for the tests in the repository. The checks of the real ledger move to `data/`, where they
still run on this computer.

**Files:** `tests/sample/` (new), `tests/{helpers, calc, days, exportFile, ledger, parse, prs, repo, review}`,
`e2e/{helpers, body, import, session}`. Single lines in
other tests, comments and `DECISIONS.md` were made up again too, since the repository is public.

### A07. The server stops when a file goes missing while it is being sent

`serve.mjs` checks that a file is there and then opens it. If a build removes it in between, the error is not handled
and the server exits. Reproduced by replacing files while pages load.

**Fix:** open the file first, and answer 404 if that fails.

**Files:** `serve.mjs`. **Test:** `tests/audit.test.ts`.

### A08. A failed save says nothing

If the browser cannot write, for example on a full disk, Import and Weigh-in do nothing and show nothing. Edits even
say "changed".

**Fix:** one place that catches a failed save and says so. This is a new message on screen.

**Files:** `src/ui/App.tsx`, `src/ui/useGymRules.ts`, `src/data/repo.ts`. **Tests:** `tests/audit.test.ts`, `e2e/audit.spec.ts`.

### A09. `Bodyweight:` in notes ignores kg, and an empty one breaks the volume

`Bodyweight: 110 kg` is stored as 110 lb. With nothing or a word after the colon the value is "not a number", and the
volume of that day shows as NaN.

**Fix:** kg is converted, a bare number stays lb, and anything else is listed under "Not read as sets". A broken value
that is already saved is passed over.

**Files:** `src/domain/parse.ts`, `src/domain/strength.ts`. **Test:** `tests/audit.test.ts`.

### A10. After midnight an open app still saves to the day before

The date of Weigh-in, Body Measurements and Unlogged workout is set once, when the page opens. If the app stays open
overnight, a weigh-in the next morning goes to yesterday unless the date is changed by hand.

**Fix:** the day is checked every minute and on return to the app. The date follows it until another one is picked.

The Fasted switch of Weigh-in still keeps its value overnight.

**Files:** `src/ui/data.tsx`, `WeighIn.tsx`, `BodyMeasurements.tsx`, `AddPlaceholder.tsx`. **Test:** `e2e/audit.spec.ts`.

### A11. The same session twice in one paste is saved twice

If the notes hold one session two times, with the same date and sets, both are added and count double.

**Decision, Dec 29:** identical copies are read once, copies with a difference are asked about, and different workouts of
one day are both kept.

**Files:** `src/domain/copies.ts` (new), `src/ui/CopiesCard.tsx` (new), `src/ui/ImportPage.tsx`. **Tests:**
`tests/copies.test.ts`, `e2e/notes.spec.ts`.

### A12. One-arm sets with one rep count give the volume of one side

gym.md says volume counts both sides. `R8 L7` does, but `Single arm lat row 50lb x8` counts 8 reps, not 16. Nothing
says whether "x8" means each side.

**Decision, Dec 29:** it does. Volume and reps count both sides. A dumbbell set written as `R8 L7` was also counted with
both hands on each side, so twice. Now it counts 15 reps of one dumbbell.

**Files:** `src/domain/strength.ts`, `src/domain/recap.ts`. **Test:** `tests/audit.test.ts`.

### A13. gym.md is ignored too

`.claude` is ignored, so a clone has no gym.md and counts with the built-in rules, which differ for 12 exercises.

**Decision, Dec 29:** gym.md goes into the repository, the rest of `.claude` does not.

**Files:** `.gitignore`.

### A14. Year Recap counts sets that do not count elsewhere

"Sets" and "Top 5 Favorite Lifts" also count failed sets, warmups and open questions. Sets per muscle does not.

**Decision, Dec 29:** failed sets count nowhere and are listed under Notes in Settings. Warmups and open questions still
count as sets in Year Recap, as before.

**Files:** `src/domain/{recap, session, strength, volume}.ts`, `src/ui/{Notes, SettingsPage, SessionPage}.tsx`. **Tests:**
`tests/audit.test.ts`, `e2e/notes.spec.ts`.

### A15. Body Measurements can show "Not measured yet" for a moment

The app waits for four of its five lists before it draws.

**Files:** `src/ui/data.tsx`. No test of its own.

### A16. Prettier skips `src/data`

The same flaw as A05. `src/data/repo.ts` has lines that are too long.

**Files:** `.prettierignore`, `src/data/db.ts`, `src/data/repo.ts`.

### A17. Docs that do not match the code

- ARCHITECTURE.md puts the React data hook in `src/data`. It is `src/ui/data.tsx`.
- README.md says the tests need `data/`, and does not say that gym.md is read from `.claude`.
- DECISIONS.md lists `ledgerName` as a field. It is gone since Dec 29.

**Files:** `README.md`, `docs/ARCHITECTURE.md`, `DECISIONS.md`.

### A18. Adding missing sets drops deleted ones for good

A set that was deleted stays in the database, marked as deleted. After "Add missing sets" on that day it is gone. No
page shows such sets, and Undo is only offered for six seconds, so nothing visible changes.

### A19. Swapping to dips or a carry hides extra plates

A stack set with extra plates that is swapped to a bodyweight exercise or a carry keeps the extra weight, but it no
longer counts. It is still shown as "Extra plates" in the edit panel. Rare, and the numbers can be corrected there.

### A20. `weekStart` is only used by its own test

Two lines. It can go together with its test.

### A21. A second import can close an open question without an answer

A number with no unit is questioned if it does not fit the others. Such numbers are stored in the usual unit until
somebody answers, and the next import took those stored guesses as proof. A doubtful number could then lose its question
and start to count. Found with the made-up ledger, after the first round of the audit.

**Fix:** if the line and its unit did not change, the question stays until it is answered or the unit is written.

**Files:** `src/domain/importPlan.ts`. **Tests:** `tests/audit.test.ts`, `e2e/import.spec.ts`.

### A22. Merging an old backup can bring a day in twice

Merge compared records by their id only. If the notes were imported again after a backup was saved, the same day has
another id in the app, so Merge added the one from the file next to it and both counted. Weigh-ins of one day could double
in the same way. Replace was not affected, and neither was an export of the same app. Found with a real old backup in a test browser,
which doubled two sessions. Its weigh-ins were on days that had none.
The code from before the audit did the same.

**Decision, Dec 29:** it works like a paste (A11). Identical days are read once, and with a difference one is picked,
or both. Weigh-ins and measurements of one day are compared in the same way.

**Files:** `src/domain/twins.ts` (new), `src/ui/{TwinsCard.tsx, copyText.ts}` (new), `src/domain/copies.ts`,
`src/data/repo.ts`, `src/ui/{RestoreBackup, CopiesCard}.tsx`. **Tests:** `tests/twins.test.ts`, `e2e/merge.spec.ts`.

## Nothing found

- **Syntax and types:** lint, Prettier, TypeScript and the build are clean. No `any` and no `@ts-` comments. The two
  double casts and the six switched-off lint rules are each needed.
- **Unsafe HTML:** none. Imported text is only ever shown as text, and the build has a strict content policy.
- **serve.mjs reach:** it listens on this computer only. Paths outside `dist` gave 404 in every form tried.
- **Dependencies:** `npm audit` finds none with known problems. All are used.
- **Secrets:** none. **Built app:** no sessions, weigh-ins or measurements. The Gym journey targets are in the code.
- **Git history:** there is none. The folder is not a git repository and the GitHub one is empty.
- **lb and kg, time zone and year boundaries:** no wrong result found.

## Feature checklist

Written at the end and compared with the code from before the first fix, which has the same pages. The tests in
`features` also pass on that older code. The last column names the
browser tests in `e2e/` that go through it.

| Feature | Where | Checked by |
| --- | --- | --- |
| Gym journey, Sets this week, Sets this year | `/` | `import`, `pages` |
| Lift on the graph, picked and kept | `/` | `features` |
| Weigh-in: steps, units, date, fasted | `/` | `body`, `audit` |
| Weigh-in list: change, delete, undo | `/body` | `body` |
| Body measurements, several at once | `/measurements` | `body` |
| Sessions: filter by day, search, unlogged workout | `/sessions`, `/recap` | `features` |
| Session on paper, with PR marks | `/sessions/:id` | `session`, `notes` |
| Session editing: sets, exercise, title, note, date, delete, undo | `/sessions/:id?edit=1` | `session`, `features` |
| Exercises: list, search, sets this year | `/lifts` | `pages`, `features` |
| Exercise editing: names, muscles, unit, step, variations, archive, merge | `/lifts?edit=<id>` | `features` |
| Exercise page: top set, estimated 1RM, graphs | `/lifts/:id` | `pages`, `features` |
| Year Recap and other years | `/recap` | `features`, `notes` |
| Import: preview, corrections, answers, dates that clash, copies | `/import` | `import`, `features`, `notes` |
| Export Personal Data, then merge or replace from that file | `/settings` | `import` |
| Open questions, x and Undo | `/questions` | `import` |
| Settings: units, theme, time zone, delete all data | `/settings` | `features`, `body` |
| Notes with failed sets (new) | `/settings` | `notes` |
| Search with Ctrl K | every page | `body` |
| Paste with Ctrl V and dropping a file | every page | `import` |
| Set rules read from gym.md | every page | `pages` |
| Works offline, and calls no other server | every page | `pages` |
| Fits a phone, both themes, no accessibility errors | every page | `pages` |
| Error screen with a backup to download | every page | `features` |

An unknown address goes to Home (`features`). `Start Gym Tracker.bat` was run by a script in a copy of the
folder, on another port: a start, a second start, a stop, and a start with Node hidden. The command that opens the
browser was recorded, not run. Closing the window by hand was not tested.

**Read:** pasted text, `.txt`, `.text`, `.md` and `.markdown` notes, the exported `.md`, and `.json` backups of versions 1 to 6.
Version 1 is the old file of locked days, and has unit tests.
The original apps of versions 2 to 5 were run with a real year of notes. Their files, and their databases opened by
the new app, kept every set, load, rep and note. The old and the new code read each file the same way. **Written:** the `.md` of Export Personal
Data, and `gym-tracker-backup.json` from the error screen.

## Files read

Root: `package.json`, `package-lock.json` (through `npm audit`), `.gitignore`, `.prettierignore`, `.prettierrc`,
`playwright.config.ts`, `serve.mjs`, `Start Gym Tracker.bat`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`,
`index.html`, `README.md`, `DECISIONS.md`, `docs/ARCHITECTURE.md`, and every file in `.claude`.

`scripts/`: build-seed, icons, ledger-report. `public/`: icon.svg (the three PNG icons are made from it).
`data/` and `seed/`: read in part, as data.

`src/`: main.tsx, index.css. `src/data/`: db, repo.

`src/domain/`: backup, bodyweight, cleanText, dates, days, gymRules, importPlan, journey, library, libraryUpdate,
locked, names, parse, prs, prune, recap, review, seed, session, sets, strength, types, units, volume.

`src/ui/`: AddPlaceholder, addSession, App, BodyMeasurements, BodyWeights, charts, components, data, DateField,
EntryList, ErrorBoundary, ExercisePicker, ExercisesPage, exportData, exportFile, FileDrop, format, groupBy, GymJourney,
HomePage, icons, ImportPage, lift, LiftPage, MuscleSets, NoteField, Popover, Questions, QuestionsPage, readImport,
RecapPage, RestoreBackup, Search, Select, SessionEditor, SessionPage, SessionsPage, SetLine, SetPanel, SettingsPage,
Shell, toast, useGymRules, WeighIn.

`tests/`: calc, days, exportFile, gymRules, helpers, ledger, parse, prs, repo, review.
`e2e/`: body, helpers, import, pages, session.
