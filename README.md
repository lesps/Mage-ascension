# Mage Ascension

A touch-first roguelike about a mage who draws spells on the way to godlike power. You trace a sigil
to cast, and precision and speed make the spell stronger.

**Play:** https://lesps.github.io/Mage-ascension/ (installs as an offline app from the browser's
Add to Home Screen or Install menu).

## Where it stands

Milestone 3 of 8, selecting and shaping. The app opens on a practice yard with five training
dummies and seven spells in two schools. Every spell starts with its school's mark, drawn anywhere:

- **Evocation** (orange), a flick: up, curling over to the right and down. Then Fire Bolt (a
  flame), Lightning Bolt (a bolt out to the right and up beside where the flame would be),
  Fireball (the flame, then one loop round its top) or Meteor Swarm (Fireball, then four meteors
  cascading down the right, each a streak and a ring where it strikes; a 9th-level test of how
  long spells feel, not tuned for fights).
- **Abjuration** (blue), a ward's curve: down, rounding off to the right. Then Shield (a rounded
  shield), Warding Bond (a figure of eight) or Dispel Magic (a slash that curls into a crook).

Every sigil is smooth curves; the only sharp corners are where one piece joins the next. Fire
Bolt's flame is milestone 2's with its tip and base rounded.

Hold your finger still for a moment and the open schools' marks float above it as a reminder; draw
from that same press, and the hold doesn't count against your speed. Once the mark shows the
school, the screen shows the path the spells still in the running share, in full, and each choice
only where it splits off: a short stub labelled with the spells it leads to. After the Evocation
mark that's the flame (Fire Bolt, Fireball) or the bolt (Lightning Bolt); after the flame, a ring
marks lifting for Fire Bolt and a stub marks the loop for Fireball. The path only changes as spells
drop out, so it never flips back and forth. Pause at a join for a third of a second and the choices
float above your finger. A spell's whole guide shows once it's the only one left. Lifting scores
the stroke as in milestone 2 (backfire, fizzle, clean cast or overchannel). Fire Bolt sits inside
Fireball: lift after the flame for Fire Bolt, or carry on into the loop for Fireball, and
Fireball sits inside Meteor Swarm the same way. Stopping partway into the next piece casts the
spell you finished, at 80% power. Lifting with only a school's mark drawn cancels: nothing is
cast or scored. A spell that casts is then held: it glows at the tip of your mage's staff (your mage stands at the
bottom of the yard). Projectiles are aimed from your mage: for Fire Bolt (first dummy in its way)
and Lightning Bolt (every dummy along it), touch where to aim and a dashed line runs from the
staff, with a turning reticle on every dummy it would hit; drag to adjust and lift to fire, or just
tap a dummy. Firing kicks your mage back with a burst of sparks. Lifting on your mage lets the
spell go. The other spells are still shaped where they land: a line from one dummy to another for
Warding Bond (they then share damage), or a circle for Fireball (everything inside; it streaks
from your staff and bursts when it arrives), Shield (a ward that soaks damage) and Dispel Magic
(ends wards and bonds), where a tap lets the spell go. Meteor Swarm is circled too, and four
meteors fall from the sky onto it. Damage rolls the SRD dice (1d10, 8d6) times
the trace's power, and the dummies show numbers, flinch, burn and crackle.

Learning is staged. Every glyph (each school's mark counts as one) has a mastery stage that rises
as you cast it cleanly: Learning, then Practised after 5 clean casts, then Memorised after 10. A
piece counts as clean at 60% precision, and it counts wherever it appears, so the flame in Fireball
counts toward Fire Bolt too. A spell is at the stage of its least practised piece, and that sets
how it's judged:

- **Learning:** the spell always casts once it's recognised, at 30% to full power set by
  precision; it can't fizzle, backfire or overchannel. Speed doesn't count, and the guide's light
  waits a little ahead of your finger instead of racing at par.
- **Practised and Memorised:** the clock, fizzles, backfires and overchannelling switch on.
- **The lane:** the guide's band is the tolerance. Anywhere inside it counts as on the line: about
  3 mm either side of the line while Learning, 2 mm at Practised and 1.5 mm at Memorised.

A first visit starts on eight short lessons, one skill at a time, each passed after three good
tries: the flame alone, then the Evocation mark alone (no clock, nothing to cast), Fire Bolt fired
at a dummy, aiming Fire Bolt by dragging, Lightning Bolt (choosing at the join), Fireball (lift or
go on, then the circle), the Abjuration mark, then Shield. The yard knows only the spells taught so
far, and the dummies stand clear of the guide (in a row below it, or either side of it when there's
no room). "Skip lessons" in the top right corner opens every spell; once skipped or done, the same
corner says "Lessons" and starts them again. After the lessons every spell is open except Meteor
Swarm, which waits until Fireball is Memorised. Tap a piece of the walkthrough to drill that piece
on its own, again and again, with its own score; drills count toward the glyph's mastery, and
"Done" in the corner goes back. Lifting after only a school's mark cancels even when a lesson knows
a single spell.

Under a spell's name, the idle yard says where it stands ("Learning: 3 clean casts to Practised"),
and the words after a cast say when a glyph moves up. Stages are saved on the device (the
`mastery` save key) with where you are in the lessons (the `lessons` key). 0.3.6 and earlier
saved no progress, so everyone starts at Learning and on the first lesson.

Learning a sigil is guided piece by piece:

- **Walkthrough:** when idle, the yard shows the spell you're learning with its pieces numbered (the
  school's mark, then each glyph). A dot runs each piece at par speed and waits at every join, and
  the piece it's on is bright with its arrows and its name. A tap on a piece drills it; a tap
  anywhere else shows the next spell (outside lessons); casting a spell makes it the one you're
  learning.
- **While you draw:** once the school is clear, the headline says which piece you're on ("2 of 3:
  Flame"), the joins on the guide fill in as you pass them with a soft tick sound (and a buzz on
  Android), a pace dot runs at par from when you set off (or waits just ahead of your finger while
  Learning), and your stroke turns orange then red
  where it drifts from the guide, with a warning at the top.
- **After a try:** your trace is coloured piece by piece with each piece's score, the weakest is
  named, and the headline gives one thing to try next (slow down through a piece, follow its arrows,
  draw quicker, or tighten a piece to overchannel). The walkthrough then highlights the weakest
  piece. Per-piece scores cut the stroke where it reaches each join, so a piece drawn too long
  doesn't push its error onto the next; the cast itself is still scored on the whole stroke. While
  Learning the hint never asks for speed.

All eight schools have their marks designed already (each starts off in its own direction and has
its own curved shape), so schools added later can't make an early mark ambiguous.

Sigils follow the grammar in the sigil compression design: each is a school opening plus a chain of
glyphs joined at sharp corners, so a later milestone can swap a mastered glyph for a short seal.
There are no enemies or mana yet; milestone 4 adds the first fight.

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
  (one tracing finger, coalesced points), the tick sound at joins, the frame loop, and when a waiting
  update reloads.
- `src/ui/Practice.ts` holds the practice yard's state with no DOM: the two-step cast (trace, then
  shape, or aim for projectiles), the held spell, the last score, effects, the yard, the streak,
  the lessons, drills and the corner button.
- `src/ui/Updates.ts` holds a downloaded update until the app says the moment is calm.
- `src/render/Viewport.ts` maps the screen to logical units (the short side is always 360).
- `src/render/Practice.ts` lays out and draws the yard: dummies, the school openings, the branches
  that narrow as you draw, the walkthrough, your strokes coloured by drift and score, and the text.
- `src/render/Effects.ts` holds cast effects as plain data (particles, rings, bolts, lightning arcs,
  floating numbers, flash, shake), steps them and draws them.
- `src/meta/Store.ts` wraps localStorage (keys prefixed `mage:`) so it never throws.
- `src/meta/Versioned.ts` loads and migrates versioned saves; `src/meta/Profile.ts`,
  `src/meta/MasterySave.ts` (each glyph's clean casts) and `src/meta/LessonsSave.ts` (where you are
  in the lessons) are the saves so far.
- `src/meta/Backup.ts` makes, reads and applies backup files of every save key (no screen uses it yet).
- `src/core/` holds game rules, free of drawing and DOM code:
  - `Trace.ts` resamples and normalizes a stroke, matches its shape against a template
    (`matchShape`, with the lane) and scores the spell from that (`scoreSpell`: speed, outcome,
    power, or the learning rules).
  - `Sigils.ts` defines glyphs (one stroke each in its own box from -1 to 1) and builds each
    spell's sigil from its school's opening plus a chain of glyphs, laid out in one shared frame.
  - `Mastery.ts` holds each glyph's stage, a spell's stage, how each stage judges a cast
    (`rulesFor`: the lane and the learning rules) and counting a cast's clean pieces.
  - `Lessons.ts` holds the lessons, a piece on its own (`pieceSigil`, for lessons and drills),
    passing a lesson, and which spells the yard knows.
  - `Coach.ts` names each piece, scores a trace piece by piece with a next-try hint, follows a
    stroke as it's drawn (how far along and how far it drifted), and times the walkthrough.
  - `Select.ts` builds the selection tree from the glyph chains, narrows the known sigils as a
    stroke grows (`Selector`), finds the path the spells still in the running share
    (`sharedPath`), and at lift casts the spell you finished if you stopped partway into the next
    piece.
  - `Shape.ts` reads the second stroke as a line, a circle or a scribble.
  - `Spells.ts` gives each sigil its spell: SRD name and level, the shape it takes and its effect.
  - `Yard.ts` is the practice yard's rules: dummies, your mage's spot, what an aimed spell would hit,
    damage, wards, bonds, dispelling, and bolts and Fireball streaks in flight.
  - `Tuning.ts` holds every scoring, selection, coaching and shape threshold.
- `test/` holds the tests (`traceKit.ts` makes synthetic finger traces, `beginnerKit.ts` a
  simulated hand that `beginner.test.ts` uses to print clean-cast rates by stage, `canvasStub.ts` records drawn
  text, `seeded.ts` is a seeded random source); `scripts/make-icons.mjs` draws the icons.
