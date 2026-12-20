# Contributing to DitDahDeck

Thanks for helping! DitDahDeck is a hobby project by K7STY, open to everyone.

## Reporting a problem
Open an issue with:
- your radio (FT-710, G90, QMX…), computer or phone, and the DitDahDeck version (shown at the bottom of Settings)
- what you did, what you expected, and what happened
- a screenshot, and for radio problems the **CAT traffic log** (Settings → Field & Advanced)

Never paste passwords or API keys into an issue.

## Building it yourself
You need Node.js 22 or newer.

```bash
npm ci
npm test            # unit tests (no radio needed)
npm run dev         # web version at http://localhost:5173
npm run app         # Mac/Windows/Linux desktop app (Electron)
npm run android:sync && npm run android:open   # Android Studio project
```

Open the app with `?demo` (e.g. http://localhost:5173/?demo) to get a simulated radio for testing.

## Pull requests
- Keep changes focused; one feature or fix per pull request.
- Run `npm test` and `npm run build` before you push (CI runs both).
- Add or update a test in `tests/` when you change protocol, logging, spotting or FT8 logic.
- Radio drivers live in `src/radio/` (one file per rig). New rigs are very welcome.
- By contributing you agree your code is released under the project's GPL-3.0-or-later license.

## Spotting and logging services
DitDahDeck talks to POTA, HOTA, Spothole, QRZ, Club Log, World Radio League, eQSL and LoTW using each user's
own keys. Please respect each service's API rules and rate limits in any change.
