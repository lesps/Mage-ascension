# Mage Ascension

Touch-first drawing roguelike (TypeScript, Vite, Canvas 2D, PWA). See README.md for the layout. The
design lives in the Claude Doc "Mage progression roguelike: design"; work goes milestone by milestone.

## Commands

- `npm test` runs all tests (Vitest + fast-check). `npm run test:deep` runs property tests 10,000 times.
- `npm run build` type-checks (`tsc --noEmit`) and builds to `dist/`.

## Rules for changes

- Write tests first for any logic. Keep README, CHANGELOG and this file accurate to the code.
- Keep game rules in `src/core` free of drawing and DOM code so tests run them in Node.
- Trace-scoring, selection, coaching and shape thresholds live only in `src/core/Tuning.ts`.
- Sigils follow the grammar in the design doc "Mage Ascension: sigil grammar and compression": a spell
  is its school's opening plus a chain of glyphs. Each glyph is one stroke in its own box from -1 to 1
  (y down, direction matters) with its entry and exit directions, smooth curves inside and
  straight at both ends. Every join turns 60 degrees or more,
  and branches out of one node of the selection tree must differ within their first third and not
  cross in their first half, with four choices or fewer per join (tests check all of these). The
  first glyph after a school's mark names the element. A spell that contains another starts with its
  chain (Fireball starts with Fire Bolt).
- Mastery belongs to glyphs (`src/core/Mastery.ts`): a spell's stage is its least practised piece's,
  and `rulesFor(stage)` sets the lane and whether it's judged as Learning (always casts, no clock).
  Compare spells at lift on strict terms, then score the pick by its own stage. Lessons and drills
  use `pieceSigil` (one glyph on its own, counted toward the same glyph's mastery).
- Keep each point's timestamp (`TimedPt`) through selection and scoring.
- Effects take a random source (`Rng`) so tests can seed them.
- Draw in logical units from `src/render/Viewport.ts`: the short side of the screen is 360 units in
  portrait or landscape, inside the safe area. Convert pointer positions with `toView`.
- Touch first: the canvas and page block scrolling, pinch and double-tap zoom, and the long-press menu.
  Keep it that way when adding UI.
- Saves are versioned (`src/meta/Versioned.ts`). To change a format, bump its `version` and add
  `migrations[old]`. Never let a build wipe or throw on saved data: unreadable data goes to
  `<key>:unreadable`, data from a newer build to `<key>:newer`. Add every new save key to `SAVE_KEYS`
  in `src/meta/Backup.ts`.
- Updates install in the background and reload only at a calm moment (`App.calmUpdate`): today, when no
  finger is down or the app is hidden. Once fights exist, never mid-fight.
- Deploys go out from `main` through `.github/workflows/deploy.yml`. The repo is `lesps/Mage-ascension`
  (capital M); the workflow passes `/<repo name>/` as `BASE_PATH`, and `vite.config.ts` defaults to it.
- Bump `version` in package.json and add a CHANGELOG entry with every change that ships.
