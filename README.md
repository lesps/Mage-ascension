# Mage Ascension

A touch-first roguelike about a mage who draws spells on the way to godlike power. You trace a sigil
to cast, and precision and speed make the spell stronger.

**Play:** https://lesps.github.io/Mage-ascension/ (installs as an offline app from the browser's
Add to Home Screen or Install menu).

## Where it stands

Milestone 1 of 8, the foundation: an installable offline web app that shows an empty night-sky stage
with the game's name and version. There is no gameplay yet. Milestone 2 adds the tracing sandbox.

## Stack

TypeScript, Vite, Canvas 2D, and `vite-plugin-pwa` for offline install, the same stack as Tidy
Simulator. Tests use Vitest with fast-check property tests. GitHub Actions runs the tests and build on
every pull request and deploys `main` to GitHub Pages.

## Commands

```sh
npm install
npm run dev        # local server
npm test           # all tests
npm run test:deep  # property tests at 10,000 runs
npm run build      # type-check and build to dist/
npm run icons      # redraw the app icons in public/icons/
```

## Layout

- `src/main.ts` starts the app and registers the service worker.
- `src/ui/App.ts` owns the canvas: sizing for the screen's pixel density and safe area, touch input,
  and when a waiting update reloads.
- `src/ui/Updates.ts` holds a downloaded update until the app says the moment is calm.
- `src/render/Viewport.ts` maps the screen to logical units (the short side is always 360).
- `src/render/Home.ts` draws the empty stage.
- `src/meta/Store.ts` wraps localStorage (keys prefixed `mage:`) so it never throws.
- `src/meta/Versioned.ts` loads and migrates versioned saves; `src/meta/Profile.ts` is the only save so far.
- `src/meta/Backup.ts` makes, reads and applies backup files of every save key (no screen uses it yet).
- `src/core/` (from milestone 2) will hold game rules, kept free of drawing and DOM code.
- `test/` holds the tests; `scripts/make-icons.mjs` draws the icons.
