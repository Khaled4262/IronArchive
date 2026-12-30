# IronArchive

An offline gym tracker that turns plain workout notes into sessions, PRs and a year of stats.

![Version](https://img.shields.io/badge/version-1.0.0-blue) ![Node](https://img.shields.io/badge/node-%3E%3D22-339933) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) ![Works offline](https://img.shields.io/badge/works-offline-ff4300)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/home-light.png">
  <img alt="Home: lift targets with the reached one crossed out in chalk, sets this week, and sets this year for each muscle" src="docs/screenshots/home-dark.png">
</picture>

*Figure: Home. A lift target you reach is crossed out in chalk. Every screenshot here shows a made-up year of training.*

## What is this?

Write your workout the way you already do in a notes app, and paste it in. IronArchive reads each line, works out the exercise, weight and reps, and asks about anything it can't read instead of guessing. From that it keeps your PRs, volume and sets per muscle.

There is no account, no server and no tracking. Everything stays in your browser, and the app works without a connection. It is made for one person per browser.

## Quick start

Requires [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/Khaled4262/IronArchive.git
cd IronArchive
npm install
npm run build
node serve.mjs
```

Open <http://localhost:4173>. On Windows, you can double-click `Start Gym Tracker.bat` after the first build. Close its window to stop the app.

**To try it with data**, open **Settings**, choose `tests/sample/ledger.txt` under **Import Data**, and press **Import**. It is a made-up year of notes. **Settings > Delete all data** clears it again.

> **Keep the address.** The browser stores your data for exactly `http://localhost:4173`. Another port or host starts empty.

## Usage

### Add a session

Paste your notes anywhere in the app with **Ctrl V**, or drop a `.txt` or `.md` file on any page. Start each session with its date. One day or a whole year works.

```text
Dec 23
Bench press 205lb x6
Incline DB press 80lb x8
Dips +45lb x8
```

![The import screen: notes on the left, and one question about an unknown exercise on the right](docs/screenshots/import.png)
*Figure: nothing is saved until you press Import. A name the app doesn't know becomes a question.*

| You write | It reads |
| --- | --- |
| `Leg press 160kg x8` | 160 kg for 8 reps. Both kg and lb work |
| `Dips +45lb x8` | Bodyweight plus 45 lb |
| `Incline DB press 80lb x8` | 80 lb in each hand |
| `Single arm lat row 100lb R8 L7` | 8 reps on the right, 7 on the left |
| `Single leg extension 70lb x10` | 10 reps on each side |
| `Farmer walk 160lb 40m` | 160 lb in total, over 40 m |
| `Deadlift 200kg x fail` | A failed set. It is kept as a note and counts nowhere |

Pasting the same day again does not add it twice. If something changed, the app asks which version to keep.

### Read it back

![A session as a page of lined paper, with two PRs in orange](docs/screenshots/session.png)
*Figure: every session is a page of paper. PRs are orange, with a small triangle.*

![Bench press over a year, with each PR as an orange dot](docs/screenshots/exercise.png)
*Figure: each exercise has its top set, estimated one-rep max and history.*

![Year Recap with workouts, sets, reps, volume and workouts per month](docs/screenshots/recap.png)
*Figure: Year Recap. The outlined block is a workout added without its sets.*

**Body Weights** and **Body Measurements** chart the rest. **Ctrl K** searches pages, exercises, sessions and settings.

### Back up

**The browser holds the only copy.** Clearing its site data deletes everything, so export now and then.

- **Settings > Export Personal Data** saves one `.md` file. You can read it, and the app can import it.
- To restore, choose that file under **Import Data**. **Merge** keeps what you have and adds what is new or newer. **Replace** starts over from the file, and asks first.

### Put it on a phone

<img alt="Home on a phone, with tabs along the bottom" src="docs/screenshots/phone.png" width="300">

*Figure: Home on a phone.*

1. Run `npm run build` and put the contents of `dist/` on any static HTTPS host. The build contains none of your sessions or weigh-ins.
2. Open the address. On iPhone, use Safari, then **Share > Add to Home Screen**. On Android, use Chrome, then **Install app**.
3. Import your export file from the installed app. The phone keeps its own data and does not sync with the computer.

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

```mermaid
sequenceDiagram
    actor You
    participant I as Import screen
    participant P as Parser
    participant D as IndexedDB
    You->>I: Paste notes
    I->>P: Read each line
    P-->>I: Sessions, and lines with a question
    I->>D: Compare with saved days
    D-->>I: New, already here, or different
    I-->>You: Preview and questions
    You->>I: Answer, then Import
    I->>D: Save everything, or nothing if it fails
```
*Figure: what happens between pasting and saving.*

**Stack:** React 19, TypeScript, Vite, Tailwind CSS 4, Dexie (IndexedDB) and a service worker. `serve.mjs` has no dependencies and listens on this computer only.

| Folder | What is in it |
| --- | --- |
| `src/domain/` | Parser, PRs, volume and backup format, as pure functions |
| `src/data/` | The database, and the one file that writes to it |
| `src/ui/` | Screens and components |
| `tests/`, `e2e/` | Unit and browser tests, on a made-up year in `tests/sample/` |

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) goes deeper, and [DECISIONS.md](DECISIONS.md) says why things work the way they do.

## Configuration

There are no environment variables. These are in **Settings** and saved in the browser:

| Setting | Default |
| --- | --- |
| Show lifts in (As logged, lb or kg) | As logged |
| Theme (System, Dark or Light) | System |
| Time zone | The computer's own, from the first start |

How sets count is in [.claude/gym.md](.claude/gym.md), in plain words. Edit a line, reopen the app, and the numbers follow:

```text
4. Bench press (1 Chest, 0.5 Front delt and Tricep)
```

`serve.mjs` hands this file to the app. A copy on another host uses the built-in rules, or the ones in the data you import.

## Development

```bash
npm run dev        # live reload, at http://localhost:5173 with its own data
npm run lint       # ESLint and Prettier
npm test           # unit tests
npm run build      # type check and build into dist/
npm run test:e2e   # browser tests on the build, in Chrome, on port 4174
npm run ledger:report -- <file>   # what the parser made of each line of your notes
```

`npm run seed` builds a starting file from your own notes in `data/`. Git ignores `data/`, `seed/` and exported files, so your training stays out of the repository. [AUDIT.md](AUDIT.md) lists the bugs found in the last full review and how each was fixed.

### Screenshots

After a UI change, retake these in `docs/screenshots/` with the made-up year, never with real data:

| File | Capture |
| --- | --- |
| `home-dark.png`, `home-light.png` | Home, in both themes |
| `import.png` | Import Data, with one unknown exercise |
| `session.png` | A session with a PR |
| `exercise.png` | Bench press |
| `recap.png` | Year Recap |
| `phone.png` | Home, 390 px wide |

## Contributing

Open an issue or pull request. Keep changes small, match the existing style and run the checks above. Use made-up numbers in tests.

## License

[MIT](LICENSE)
