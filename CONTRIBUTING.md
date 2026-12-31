# Contributing to DitDahDeck

Thanks for helping! DitDahDeck is a hobby project by K7STY, open to everyone.

## Reporting a problem or suggesting a feature
Use the forms: [report a bug](https://github.com/ivanemoore/ditdahdeck/issues/new?template=bug_report.yml),
[suggest a feature](https://github.com/ivanemoore/ditdahdeck/issues/new?template=feature_request.yml) or
[send a radio report](https://github.com/ivanemoore/ditdahdeck/issues/new?template=radio_report.yml).

For a bug, attach the diagnostics report (Settings → Advanced → **Save diagnostics report…**). It includes the CAT
log and leaves out passwords, API keys and email addresses, but issues are public and it does contain your settings,
so read it first. Never paste passwords or API keys into an issue. For a security problem, email ivan@k7sty.com instead.

## Building it yourself
You need Node.js 24 or newer.

```bash
npm ci
npm test            # unit tests (no radio needed)
npm run build && npm run test:browser && npm run test:layout   # the app in a browser, and layout at every screen size
npm run test:macfit # the desktop app at Mac window sizes: text, menus and windows that don't fit (after npm run build; xvfb-run -a on Linux)
npm run test:androidfit # phones, a foldable and a tablet: the same, plus buttons too small to tap (after npm run build)
npm run shots -- /tmp/shots   # the How-To and store screenshots (made-up data; after npm run build)
npm run dev         # web version at http://localhost:5173
npm run app         # Mac/Windows/Linux desktop app (Electron)
npm run android:sync && npm run android:open   # Android Studio project
```

To build an installable package on your own computer, build the web app first, then package it (`npm run linux`,
`npm run mac` and `npm run windows` do both). For just the computer you're on, e.g. a 64-bit Linux PC:

```bash
git pull && npm ci
npm run build && npx electron-builder --linux deb --x64
sudo apt install ./release/DitDahDeck-*-linux-amd64.deb
```

Packaging without `npm run build` first stops with "dist/index.html is missing" (before, it made an app with a blank
window).

Open the app with `?demo` (e.g. http://localhost:5173/?demo) to get a simulated radio for testing.

## Pull requests
- Keep changes focused; one feature or fix per pull request.
- Run `npm test`, `npm run build`, `npm run test:browser` and `npm run test:layout` before you push (CI runs them all). After changing a window, or the Mac app, also run `npm run test:macfit`; after changing anything a phone shows, `npm run test:androidfit`. More in [docs/QA-TESTS.md](docs/QA-TESTS.md).
- Add or update a test in `tests/` when you change protocol, logging, spotting or FT8 logic.
- **Every bug you fix gets a test** on the QA test list ([docs/QA-TESTS.md](docs/QA-TESTS.md)): automated where it can be, manual steps where it needs a radio or a phone, and a note of what it caught.
- Radio drivers live in `src/radio/` (one file per rig). New rigs are very welcome.
- By contributing you agree your code is released under the project's GPL-3.0-or-later license.

## Spotting and logging services
DitDahDeck talks to POTA, HOTA, Spothole, QRZ, Club Log, World Radio League, eQSL and LoTW using each user's
own keys. Please respect each service's API rules and rate limits in any change.

## The website
[ditdahdeck.com](https://www.ditdahdeck.com) is built from `website/` (pages, styles), `docs/HOWTO.md` (the
guide) and `docs/FAQ.md`. `npm run site` builds it into `site/`; open `site/index.html` to look at it. A push to `main` publishes it.
