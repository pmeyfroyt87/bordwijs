# Bordwijs

A Dutch-language web app (PWA) for iPhone that helps a household lose weight:
photograph your ingredients and get lunch and dinner recipes with quantities
calculated so that each person reaches their own calorie and macro targets.

Live: https://pmeyfroyt87.github.io/bordwijs/

All data stays on the phone (IndexedDB). The page talks only to itself and to
the Claude API, with an API key you paste into the app. There is no server.

## Development

Requires Node.js 22.12 or newer.

```bash
npm install      # once
npm run dev      # local dev server
npm test         # unit tests (targets, backup, parsing)
npm run build    # type check + production build in dist/
npm run icons    # redraw the app icons in public/icons
```

Every push to `main` runs the tests and publishes the site to GitHub Pages
(see `.github/workflows/deploy.yml`).

## Code map

- `src/lib/targets.ts`: daily and per-meal targets (Mifflin-St Jeor, minimums, macros, gym days)
- `src/lib/db.ts`: IndexedDB storage
- `src/lib/backup.ts`: backup file format and the monthly reminder
- `src/lib/claude.ts`: Claude API client for the browser, error messages, cost estimate
- `src/screens/`: the screens (Vandaag, Koken, Profielen, Meer)
- `src/ui/`: small DOM helpers, no framework

Bordwijs gives estimates and is not medical advice.
