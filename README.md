# IronArchive

An offline gym tracker that turns plain workout notes into sessions, PRs and a year of stats.

![Version](https://img.shields.io/badge/version-1.0.0-blue) ![Node](https://img.shields.io/badge/node-%3E%3D22-339933) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) ![Works offline](https://img.shields.io/badge/works-offline-ff4300)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/home-light.png">
  <img alt="Home: lift targets with the reached one crossed out in chalk, sets this week, and sets this year for each muscle" src="docs/screenshots/home-dark.png">
</picture>

*Figure: Home. A target you reach is crossed out in chalk. All screenshots show a made-up year of training.*

## What is this?

Paste your workout the way you write it in a notes app. IronArchive reads the exercise, weight and reps from each line, asks about what it can't read, and keeps your PRs, volume and sets per muscle. There is no account, server or tracking: everything stays in your browser.

## Quick start

Requires [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/Khaled4262/IronArchive.git
cd IronArchive
npm install
npm run build
node serve.mjs     # or double-click "Start Gym Tracker.bat" on Windows
```

Open <http://localhost:4173>, and keep that address: your data belongs to it, and another port starts empty. To try the app with data, import `tests/sample/ledger.txt` in **Settings**. **Delete all data** clears it again.

## Usage

Press **Ctrl V** anywhere in the app, or drop a `.txt` or `.md` file on it. Start each session with its date, such as `Dec 23`. Nothing is saved until you press **Import**, and a day you paste twice is not added twice.

| You write | It reads |
| --- | --- |
| `Leg press 160kg x8` | 160 kg for 8 reps. Both kg and lb work |
| `Dips +45lb x8` | Bodyweight plus 45 lb |
| `Incline DB press 80lb x8` | 80 lb in each hand |
| `Single arm lat row 100lb R8 L7` | 8 reps right, 7 left. A plain `x8` means 8 on each side |
| `Farmer walk 160lb 40m` | 160 lb in total, over 40 m |
| `Deadlift 200kg x fail` | A failed set, kept as a note and counted nowhere |

| | |
| --- | --- |
| ![Import screen with one question about an unknown exercise](docs/screenshots/import.png) | ![A session as a page of lined paper, with two PRs in orange](docs/screenshots/session.png) |
| ![Bench press over a year, with each PR as an orange dot](docs/screenshots/exercise.png) | ![Year Recap with totals and workouts per month](docs/screenshots/recap.png) |

*Figure: importing notes, a session with its PRs in orange, one exercise over the year, and Year Recap.*

**Ctrl K** searches everything. Units, theme and time zone are in **Settings**. How sets count is in [.claude/gym.md](.claude/gym.md): edit a line, reopen the app, and the numbers follow.

**Back up:** the browser holds the only copy, and clearing its site data deletes it. **Settings > Export Personal Data** saves one readable `.md` file. Import it to restore: **Merge** adds what is new or newer, **Replace** starts over from the file.

**On a phone:** put the contents of `dist/` on any HTTPS host, open it, and choose **Add to Home Screen** (iPhone) or **Install app** (Android). The build holds none of your sessions, and the phone does not sync with the computer.

## How it works

```mermaid
flowchart LR
    N["Notes: pasted text or a file"] --> P["Parser"]
    P --> R["Preview and questions"]
    R -- "Import" --> D[("IndexedDB, in the browser")]
    B["Exported file"] -- "Merge or Replace" --> D
    D -- "Export" --> B
    D --> C["PRs, volume, sets per muscle"]
    G["gym.md: set rules"] --> C
    C --> U["Screens"]
```
*Figure: PRs and totals are never stored. They are worked out again after every change, so fixing an old set also fixes every PR after it.*

**Stack:** React 19, TypeScript, Vite, Tailwind CSS 4, Dexie (IndexedDB) and a service worker. See [ARCHITECTURE.md](docs/ARCHITECTURE.md) for the code, [DECISIONS.md](DECISIONS.md) for the reasons and [AUDIT.md](AUDIT.md) for the last full review.

## Development

```bash
npm run dev        # live reload on port 5173, with its own data
npm run lint       # ESLint and Prettier
npm test           # unit tests
npm run build      # type check and build into dist/
npm run test:e2e   # browser tests on the build, in Chrome
```

Issues and pull requests are welcome. Keep changes small, run the checks above, and use only made-up data in tests and screenshots.

## License

[MIT](LICENSE)
