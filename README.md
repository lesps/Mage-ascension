# Mage Ascension

A touch-first roguelike about a mage who draws spells on the way to godlike power. You trace a sigil
to cast, and precision and speed make the spell stronger.

**Play:** https://lesps.github.io/Mage-ascension/ (installs as an offline app from the browser's
Add to Home Screen or Install menu).

## Where it stands

Milestone 2 of 8, the tracing sandbox. The app opens on one sigil, Fire Bolt (a flame), shown as a
faint guide with a start dot, arrows and a dot that runs the stroke at par speed. Trace it with a
finger (or mouse) and the trace is scored on precision and speed:

- **Backfire:** very imprecise. A red burst, a shake, negative power.
- **Fizzle:** sloppy. A puff of smoke, no power.
- **Clean cast:** casts as written, 0.8× to 1.2× power, with a fire bolt.
- **Overchannel:** near-perfect and quick. A white-hot burst, shockwaves and up to 2× power.

After each cast the screen shows precision, speed, power and time, and your stroke stays, coloured
gold where it followed the sigil and orange or red where it strayed. Precision measures shape: the
stroke is compared after centring and scaling, so where and how big you draw doesn't matter, but
direction and stroke order do. Every scoring knob is in `src/core/Tuning.ts`. There are no enemies,
no selection and no saving yet; milestone 3 adds selecting and shaping.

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
- `src/ui/App.ts` owns the canvas: sizing for the screen's pixel density and safe area, touch input
  (one tracing finger, coalesced points), the frame loop, and when a waiting update reloads.
- `src/ui/Sandbox.ts` holds the sandbox's state (the stroke, the last score, effects, streak) with no DOM.
- `src/ui/Updates.ts` holds a downloaded update until the app says the moment is calm.
- `src/render/Viewport.ts` maps the screen to logical units (the short side is always 360).
- `src/render/Sandbox.ts` lays out and draws the sandbox: guide, stroke, result text.
- `src/render/Effects.ts` holds cast effects as plain data (particles, rings, bolts, flash, shake),
  steps them and draws them.
- `src/meta/Store.ts` wraps localStorage (keys prefixed `mage:`) so it never throws.
- `src/meta/Versioned.ts` loads and migrates versioned saves; `src/meta/Profile.ts` is the only save so far.
- `src/meta/Backup.ts` makes, reads and applies backup files of every save key (no screen uses it yet).
- `src/core/` holds game rules, free of drawing and DOM code: `Trace.ts` resamples, normalizes and
  scores a stroke against a sigil; `Sigils.ts` defines sigils as one-stroke templates; `Tuning.ts`
  holds every scoring threshold.
- `test/` holds the tests (`traceKit.ts` makes synthetic finger traces, `canvasStub.ts` records drawn
  text); `scripts/make-icons.mjs` draws the icons.
