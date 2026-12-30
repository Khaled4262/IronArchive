# Gym Tracker

A single-user gym log that works offline. React, TypeScript, Vite, Dexie (IndexedDB) and a service worker.
There is no account, server or analytics. All data stays in the browser it was entered in.

## Run it on a computer

The built version needs only Node: double-click `Start Gym Tracker.bat` on Windows, or run
`node serve.mjs`. Close the window to stop it.

To build it from this source:

Needs Node 22 or newer.

```
npm install
npm run build
node serve.mjs
```

Open http://localhost:4173. Data belongs to that exact address, so keep the port. For development with live reload, use `npm run dev`.

## Load your data

1. Open Settings.
2. Choose `gym-tracker-seed.json` and press Merge.

The seed holds the ledger, weigh-ins and settings. `npm run seed` builds it again from `data/` into `seed/`. Both
folders are personal: they are not in the repository, and not part of the built app. Without them, start by pasting
or choosing your own notes.

If lines are unclear, Settings links to them under Import Data. Each answer fixes every line it covers.
The x takes a question off the list without an answer. Its sets do not count toward PRs or volume until they
are answered, or corrected in the notes and imported again.

## Add a session

Open Settings and paste it under Import Data, or choose a notes file. Text can also be pasted anywhere in the app with
Ctrl+V, and a file dropped on any page. The import screen opens with the text already read. A whole year works too, pasted or as a .txt or .md file: start each session
with its date. Years left out are worked out from the order of the dates. A day that is in the text twice is read once.
If the two differ, the screen asks which one to keep.

A saved session has Edit for corrections. Failed sets are listed under Notes in Settings and count nowhere.

## Set rules

`.claude/gym.md` says how sets, volume and records are counted. The app reads the lines under "Sets for each exercise"
each time it is opened, so an edit there is enough. The rest of that file describes what is built in.

## Put it on a phone

An installed app that works offline needs an HTTPS address. After `npm run build`, put the contents of
`dist/` on any static HTTPS host. The build holds no sessions, weigh-ins or body measurements. The bench press and
deadlift targets of Gym journey are part of the code. gym.md is not part of the build, so there the app counts with its
built-in rules, or with the ones in the data you import.

- iPhone: open the address in Safari, Share, Add to Home Screen. Import the seed file from the installed
  app, since it can keep its storage apart from Safari.
- Android: open the address in Chrome, menu, Install app.

Open it once online. After that it works without a connection.

## Backups

The browser is the only place the data lives. Clearing site data, removing the app or losing the phone
deletes it.

- Export Personal Data in Settings saves one .md file with everything, to read and to import again. Keep it somewhere other than the phone.
- To restore or move to another device, choose that file in Settings under Import Data. Merge adds new and newer records, reads a day that is
  already here once, and asks which one to keep if it differs. Replace
  removes what is there first, always asks, and needs a full export. A file with no weigh-ins or no measurements
  leaves the ones in the app alone. Import reads the data at the end of the file, not the lists above it.
  Older .json exports still work.
- Changing the address the app is hosted at starts an empty database. Back up first, then import there.

## Tests

```
npm test             # calculations, parser, import, storage
npx playwright install chrome   # once, if Chrome is not installed
npm run build && npm run test:e2e   # browser tests on the built app, on port 4174
npm run lint
npm run ledger:report -- <file>   # what the parser made of each line of your notes
```

The tests use the made-up year in `tests/sample/`. `.gitignore` keeps `data/`, `seed/` and exported files out of git.
A `*.test.ts` file in `data/` also runs with `npm test`, on the computer that has it.

`AUDIT.md` lists the bugs found and how each was fixed. `DECISIONS.md` lists the defaults chosen. `docs/ARCHITECTURE.md` explains the code.
