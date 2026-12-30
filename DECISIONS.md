# Decisions

## Thirteenth round, Dec 29

- **"x8" with one arm or one leg is 8 reps on each side.** Volume and reps count both. `R8 L7` counts what is written.
- **A failed set is a note, not a working set.** It is in no count: Year Recap, sets this week, sets this year and the
  Sets line of its session leave it out. All of them are listed under Notes in Settings, on paper like a session. The
  line also stays in the session it was written in.
- **A PR is orange wherever its numbers stand**, with the small triangle next to it, so it does not depend on color.
  The heaviest set of an exercise is orange on Home, on its own page and in Year Recap even if it was the first one or
  only as heavy as one before. The count of PRs did not change: it takes a heavier set than any before.
- **The same day twice in one paste:** two copies that are the same line by line are read once. If one has a fix or an
  extra set, the screen asks which to keep, and Import waits for the answer. Two workouts of one day that share less
  than half of their exercises are both kept, and so is the same workout on two dates.
- **Merging a backup works like a paste.** A day that is here under another id, because the notes were imported again
  since, is read once if nothing differs. With a difference in sets, title, note or bodyweight the screen asks: the one
  here, the one in the file, or both. Merge waits for the answer. Weigh-ins are compared by day, measurements by day and
  place. What is replaced is marked as deleted. Replace asks nothing, and a day that is only in the file is added.
- **The time zone starts as the one of the computer.** It is saved on the first start and changed only in Settings after
  that, so a trip does not move days. An app that was already in use keeps its zone.
- **gym.md is in the repository**, since others may follow it. The rest of `.claude` is not.
- **A save that fails says so**, and nothing of it is kept.
- **A damaged backup is mended, not refused**: what is missing gets a safe value. Whole files are not changed.
- **If two exercises were merged, the gym.md line with the name that stays counts.** The other line does nothing.
- **`Bodyweight:` in notes can be in kg.** Without a unit it is lb.
- **An open question about the unit stays open** when the same notes are imported again, until it is answered or the
  unit is written.
- **An app left open follows the day.** The dates of Weigh-in, Body Measurements and Unlogged workout move to the new
  day, unless another one was picked. The Fasted switch stays as it was left.
- **The tests use a made-up year of notes.** The checks of the real ledger run only where `data/` is.

## Twelfth round, Dec 29

- **Year Recap is the last page in the side bar, below Settings.** A thin orange line stands above Sessions and above
  Settings, as wide as the icons and names. Phone tabs have the same order and no lines.
- **The one color is a lava orange**, #ff4300 on dark. On light and on paper it is darker, so text in it stays readable.
- **Export Personal Data saves one .md file.** It lists the weigh-ins, measurements and sessions in words, newest first,
  and ends with the same as data. Import reads only the data, so nothing is lost in the wording, and a change made to
  the lists is not read. An export with damaged data is refused, never read as sessions. Older .json exports still work.
- **A file with no weigh-ins, or no measurements, leaves the ones in the app alone**, with Merge and with Replace.
- **The import screen shows when an export was saved**, so the newest one is easy to tell.

## Eleventh round, Dec 29

- **A session is one sheet of paper in pencil**: the date, then the kind of day, then sets, volume and PRs, then the
  exercises, with an empty line between the parts. The font is Patrick Hand, bundled with the app.
- **A wrist handle is the cuff.** Its sets have the tag "cuff" now, and the overhead ones are under Cuffed single
  overhead tricep extension. No number changed. The backup format is version 6 and older files still import.
- **The rules in gym.md also hold right after all data is deleted or replaced.** Before, the app counted with its
  built-in rules until it was opened again, so the sets of some muscles were a little off.

## Tenth round, Dec 29

- **Single overhead tricep cable is gone.** It is the same lift as Single overhead tricep extension, which keeps all its
  sets, except those with a cuff: they are under Cuffed single overhead tricep extension. The old name, with or without
  "cuff", still leads to them. No number changed. The backup format is version 5 and older files still import.

## Ninth round, Dec 29

- **New drop sets are not offered**, since they are no longer trained. Old ones still count and can be corrected or
  removed, and a drop set in imported notes is still read.
- **Six exercises were added**: Guillotine press, Overhead tricep extension, its single, cuffed single and DB versions,
  and Close grip bench press. Stored sets written as "Close grip bench" moved to the last one from Close grip Smith.
  Their numbers did not change.
- **In gym.md a muscle without a number gets a full set.**

## Eighth round, Dec 29

- **Gym journey shows lb, with the same weight in kg below it.**
- **The rules in gym.md are numbered lines**, such as "2. Smith incline press (1 Chest, 0.5 Front delt and Tricep)",
  under a heading for each muscle group. An amount goes for every muscle up to the next amount.
- **A PR is the heaviest top set by weight.** More reps, or a higher estimated 1RM, is not one. The wait until the
  third session is gone, so PRs start from the second session: the first has nothing to beat.
- **Bodyweight for pull ups and dips is the weigh-in of that day, or the closest one within three days.** If two are
  equally close, the earlier one counts. Without one, the bodyweight written in the notes counts. If there is none
  either, that day has no volume and no estimated 1RM for them.

## Seventh round, Dec 29

- **gym.md is written to be read by people**, grouped by muscle.
  The app adapts to that layout, not the other way round.
- **Year Recap is in the side bar.**
- **The app reads "Sets for each exercise" from `.claude/gym.md`** through `serve.mjs`, on opening and on every return
  to it. Only a line that changed counts, so an edit in the app stays until its line changes. A line that cannot be
  read is named and changes nothing. Other sections are text for people and are built in by hand.
- **Sets this week covers the last seven days**, today included.
- **Replace always asks**, lists what is removed and offers an export first.
- **Only a full export can replace everything.** A file without one of the lists or the settings can be merged. The
  old locked-day file (version 1) holds one list, so it can only be merged.
- **A file with a repeated or empty id, or an impossible time, is refused.** Times are compared as moments, whatever
  their offset. The merge preview and the merge use the same plan.

## Sixth round, Dec 29

- **Exercises are named as in Lifting ledger 2026.md**, in one casing and without its typing errors. Ids did not
  change. Stored libraries and older backups are renamed on opening, unless a name or muscle was changed in the app.
- **`.claude/gym.md` holds the set rules**, with the sets each exercise gives. Assisting muscles always count half.
- **The side bar is one list**: Home, Sessions, Exercises, Body Weights, Body Measurements, Settings. Year Recap is
  opened from Sets this year on Home, or with the search.
- **Gym journey works out what is achieved** from the sets: the weight, or more, for one full rep.
- **A session is one sheet of paper** with a line for each exercise. The text export and Send as text are gone.
- **Top 5 Heaviest Lifts goes by the weight of the top set**, not by e1RM. Carries have no reps and are left out.
- **Export has no options.** One file holds everything and can be imported again.
- **Weekly goals and the bodyweight fallback cannot be changed any more**, since their widgets were removed.
  Stored values still count.
- **An unchanged ledger line that the app understands by now is settled** when the notes are imported again.

## Fifth round, Dec 28

- **Sets this year on Training lists 13 muscles in the order of gym.md.** Upper back includes the upper traps and Core
  is the abs. Glutes, calves and inner and outer thigh are not on the list. It has no goal line, since the weekly
  goals are per group, such as legs. The goals are under Sets this week and in Year Recap.
- **Recent sessions is gone from Training.** Sessions has the full list.
- **Exercises shows sets this year instead of sessions**, counted like the sets on Training: no warmups, failed
  sets or open questions. The list starts with the exercise that has the most.

## Fourth round, Dec 27

- **Training only looks back.** Sets this year took the place of Add a session. Sessions come in through Import
  Data, a paste on any page, or a file dropped on any page.
- **An unclear line can be taken off the list with its x**, with an Undo. Nothing about the set changes, so it
  still does not count toward PRs or volume until it is answered, or corrected and imported again.

## Third round, Dec 25

Where this differs from the rounds below, this is what counts.

- **A side bar on the left holds every page**, with Body Weights and Body Measurements as pages of their own.
  On a phone the same pages are under Training, Body and More.
- **Sessions are added by text or file, not set by set.** The day picker, the filled-in workout and the Log
  button are gone. Saved sessions can still be corrected with Edit. A workout that was left open keeps the
  sets that were logged, and one with nothing logged is not shown but stays in the database.
- **Every measurement is always on the page**, both arms first and largest, each with its own field. One date
  and one Save cover all that was filled in. A new kind gets a name and then its own tile.
- **Dates open the app's own calendar**, with a dot on days that have an entry. Long lists open the app's own
  list with a search. No control of the browser or Windows is left.
- **Round corners and surfaces instead of boxes and lines.** What floats over a page is one step lighter.
- **Text is cleaned and checked before it is read**: 4,000,000 characters at most, odd characters taken out,
  and lines that cannot be sets are listed instead of guessed. Sets above the first date ask for a day.

## Layout, Dec 25, second round

- **Tabs are Training, Body and More.** Body holds Body Weights and Body Measurements on one page. More holds
  Look back and Settings, three rows each.
- **The kg/lb button on Body changes bodyweight only** (`bodyweightUnit`), so lifts stay as logged.
- **Sets per muscle is part of Year Recap** and covers Jan 1 to today. The weekly numbers are multiplied by the
  weeks so far. The week-by-week view is gone. Weekly totals stay on Training.
- **Backup has no page of its own.** Saving is in Export History, reading in Import Data, deleting in Settings.
- **A date without a year gets one from the order of the dates**, and the newest is never in the future.
- **Theme follows the system on a new install.** A saved choice stays.
- **What cannot be undone needs a one-second hold.** The rest has Undo.
- **Only the app's own files can load** (Content-Security-Policy, added to the build).
- **`glob` is overridden in package.json** because the version Workbox asks for has known problems.

## Redesign, Dec 25

Built from written answers about the first version. Where an answer was blank, the suggested choice was used.

- **Three tabs: Training, Bodyweight, More.** Everything that is not logging is under More.
- **Three day types with a fixed layout**, in `src/domain/days.ts`: Chest & Back (3 and 3, alternating),
  Shoulder & Arms (3 shoulder, 2 biceps, 2 triceps), Legs (2 quad, 2 hamstring, 1 inner thigh, 2 calves).
- **A day opens already filled in.** The exercises are those of the last session of that day, topped up to
  the layout from recent sessions. Change swaps one for another of the same kind. A place is left out when
  no exercise in the ledger fits: there is only one calf exercise, so Legs opens with six.
- **Every set is a working set.** The only other kind that can be made is a drop set. Old warm-up and other
  set types in the data keep their type. Reps 0 still records a failed attempt.
- **After Log, the panel goes to the next open set** of the same exercise, then on down the list, then back
  to skipped ones. Sets never logged are dropped at Finish.
- **Removed from the screens: goals, locked calorie days, pain log, templates, rest timer, recovery hints,
  planned loss.** Old records of these stay in the database and in backups, and nothing deletes them.
- **Weekly set numbers stay**, since sets per muscle was the chosen progress view. They are editable.
- **One color.** Orange marks the current set, the main button and PRs. Everything else is black, white, gray.
- **The line graph is drawn by the app.** Recharts was 460 kB for one line. It was removed.
- **Barlow is bundled with the app**, so no font is loaded from another server.
- **No database change**, so data from the first version opens as it is.

## The ledger

- **Likely typing errors are left alone and flagged**, such as `Cable Side Delt 22lb x144` or a shoulder press of
  1 pound. They do not count until confirmed.
- **An ambiguous line is never guessed.** It is kept as written and becomes a question, and lines with the same doubt
  are one question. `npm run ledger:report` lists them.
- **A bare number uses the exercise's default unit, then gets checked.** If the other unit fits the
  loads typed with a unit much better, the set is flagged. Example: `Incline press 64(32)` is 32 lb per hand by
  default, but 32 kg fits if the other days say 70 lb. Nothing is converted without a tap.
- **`Outer thigh x3` with no weight** may mean 3 sets, not 3 reps. It is kept as written and flagged.
  `3x inner thigh` is read as 3 empty sets.
- **Sets with an open question about the load, reps, unit or exercise do not count** toward PRs, volume
  or weekly sets until answered. A wrong reading would otherwise become an all-time PR.
- **Unknown exercise names go to "Unsorted"** with the original name kept, for example `Row`,
  `Curl`, `Single Arm Lat` and `incline barbell`.

## Exercises

- **`Leg curl` and `Leg extension` are their own two-leg exercises.** The brief lists them as names for the
  single-leg versions, but the ledger has both on one day, and the
  brief also says never to merge single and double. `Leg Curl 20kg x10 (single)` is read as single-leg.
- **Hack squat and pendulum squat, and decline crunch and cable crunch, are separate.** Single-arm Kelso is
  separate from barbell Kelso.
- **Added because the ledger uses them:** chest press machine, machine dip, machine row, scapula dip,
  bicep curl, seated DB curl, reverse curl, tricep pushdown, and a single-arm overhead tricep cable next
  to the two-hand version.
- **Some tags split the PR pool:** cuff on cable arm work, Smith and elevated on RDL,
  kettlebell on military press, neutral and narrow grip on pulldowns, elbow on single-arm pulldowns.
  Each exercise has a setting for this. Open and close thumb do not split.
- **The weight of a full stack is read from the line if it is there**, such as `Stack(250pounds)`. Others are asked once.

## Data model additions

- `Exercise`: `parenAliases` (names that mean dumbbells
  only when written `180(90)`), `unitVaries`, `separateTags`.
- `SetEntry`: `note`, `review` (open questions, `dismissed` once taken off the list), `extraLoadUnknown`, `ghost` (prefilled, not confirmed).
- `ExerciseEntry`: `nameText` while the exercise is unknown.
- `LockedDay` (no longer shown): `locked`, because kcal or a planned high day can be recorded on an unlocked day.
- `Goal` (no longer shown): `targetReps`, optional `targetDate`.
- Weekly targets are per muscle group. One leg press set trains quads and glutes but counts once for legs.

## Calculations

- **The top set of dips and pull-ups is the added weight.** e1RM uses bodyweight plus added weight.
  Otherwise losing weight would hide a real PR.
- **The e1RM of a left/right set uses the weaker side.** Volume counts both sides, also for one-arm and one-leg sets with
  one number of reps (Dec 29).
- **Farmer walks** get top set PRs, and no volume or e1RM.
- **In a drop set, the first weight can be a PR.** Later weights only add volume.
- **"Longest logging streak" is in weeks**, not in days.

## Import, export and seed

- **Personal data is not built into the app.** The seed is a backup file imported once. If the app is hosted
  somewhere public, its files hold no ledger, weights or goals.
- **Re-importing recognises a session by its values or by its original lines**, so a corrected session is
  not imported again as new.
- **A line corrected in the notes takes the place of the unclear one** when the session is imported again, also
  when the exercise or unit changed. Lines that were not touched keep their answers and edits. If a clear set
  would be lost, the date is listed as a clash instead.
- **The import year defaults to the current year and can be changed.** A date in the future is flagged.
- **Exports leave the year off for 2026 dates while it is 2026** and include it after that.
- **Extra text-format words**, for things the ledger has no notation for: `R8 L7`, `[warmup]`, `#tag`,
  `// note`, `Title:`, `Note:`, `Exercise note:`, `Bodyweight:`.
- **The githealth locked-day file has no screen any more**, since locked days were removed. The reader stays
  because it is version 1 of the backup format.

## Not built

- Daily steps and the supplement checklist (section 7.11, marked lowest priority) and the shareable
  recap image (marked v1.1).
