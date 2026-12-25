# Changelog

## 0.3.9 (2026-12-25)

- In the lessons for a single piece (the flame and each mark), the line at the bottom no longer
  offers to drill a piece, since the lesson already is one.

## 0.3.8 (2026-12-25)

The rest of the training plan.

- Lessons: eight short steps, one skill at a time, each passed after three good tries. The flame
  alone, the Evocation mark alone, Fire Bolt fired at a dummy, aiming by dragging, Lightning Bolt,
  Fireball (lift or go on, then the circle), the Abjuration mark, then Shield. The yard knows only
  the spells taught so far. "Skip lessons" in the corner opens every spell, and "Lessons" starts
  them again. Progress is saved (new `lessons` save key, in backups).
- After the lessons, Meteor Swarm waits until Fireball is Memorised.
- Drill one piece: tap a piece in the walkthrough to trace just that glyph again and again, with
  its own score. It counts toward the glyph's mastery; "Done" goes back.
- Clear space to draw: during lessons the dummies stand clear of the guide, in a row below it or
  either side of it.
- Lifting after only the mark now cancels even when the yard knows a single spell.

## 0.3.7 (2026-12-25)

The first part of the training plan, after your feel test of 0.3.6 ("too difficult to do").

- Mastery stages arrive early from milestone 6: each glyph is Learning, then Practised after 5
  clean casts, then Memorised after 10, counted wherever it appears and saved on the device (new
  `mastery` save key, in backups). A spell is at the stage of its least practised piece.
- A Learning spell always casts once recognised, at 30% to full power set by precision, with no
  fizzle, backfire or overchannel. Fizzles, backfires and the clock switch on at Practised.
- No clock while learning: speed doesn't count, and the guide's light waits just ahead of your
  finger instead of racing at par.
- A lane that narrows: the guide's band is the tolerance, about 3 mm either side of the line while
  Learning, 2 mm at Practised and 1.5 mm at Memorised.
- The idle yard says how many clean casts a spell needs for its next stage, and the words after a
  cast say when a glyph moves up.
- In a simulated careful beginner's hand (3.5 mm off, three times par), Fire Bolt now casts every
  time, and 78% of tries are clean on their own merits, against none under 0.3.6's rules.

## 0.3.6 (2026-12-23)

A cancel, and a long test spell, after your feel test of 0.3.5.

- Lifting with only a school's mark drawn now cancels: nothing is cast, scored or counted against
  your streak.
- Meteor Swarm, a 9th-level Evocation spell, tests the grammar at high tier: Fireball's whole
  stroke, then four meteors, each a streak that bends right and a ring where it strikes, cascading
  down the right of the flame. Par is 3.2 s. Lift after the loop for Fireball, or go on for Meteor
  Swarm; stopping partway through the meteors casts Fireball at 80% power.
- Circle where the meteors fall: your mage calls them down, four meteors strike round the circle
  one after another, and everything inside takes 40d6 fire (the SRD's four meteors as one circle).
  It's a test spell, not tuned for fights.
- After-try scores now cut long chains of alike pieces at the right joins, and with a long spell
  the headline says "Loop: lift for Fireball, or go on for Meteor Swarm".

## 0.3.5 (2026-12-22)

Aiming projectiles from your mage, after your feel test of 0.3.4 ("Much better. We can work with
this. Now make the cast controls more fun").

- Your mage now stands at the bottom of the yard, and a held spell glows at the tip of its staff.
- Fire Bolt and Lightning Bolt are aimed from your mage instead of drawn as a line: touch where to
  aim and a dashed line runs from the staff, with a turning reticle on every dummy it would hit.
  Drag to adjust, lift to fire, or just tap a dummy to fire at it. A bolt stops at the first dummy
  in its way, and the reticle shows which one.
- Firing kicks your mage back with a burst of sparks and a small shake.
- Lifting on your mage lets an aimed spell go.
- Fireball is still placed with a circle, but now streaks from your staff and bursts when it
  arrives. Shield, Dispel Magic and Warding Bond are unchanged.

## 0.3.4 (2026-12-21)

Easier choosing between spells in a school, from the interface review you asked for (you picked all
seven changes).

- Once the school is clear, the screen shows only the path the spells still in the running share,
  then each choice as a short labelled stub where it splits off, not every spell's whole shape. A
  spell's whole guide shows once it's the only one left.
- After the flame, a ring marks "Lift: Fire Bolt" and a stub marks the loop for Fireball, and the
  headline says "Flame: lift for Fire Bolt, or go on for Fireball".
- No more flicker: while spells share a path the screen follows the shortest one (Fire Bolt during
  the flame) and only moves on as spells drop out, never back.
- Pause at a join for a third of a second and the choices float above your finger, like the school
  marks do. The pause counts towards your time.
- Lightning Bolt is redrawn: after the mark it runs out to the right under the flame's base, then up
  beside it, so it never crosses the flame or Fireball's loop. It also splits from the flame almost
  at once.
- Stopping partway round Fireball's loop now casts the Fire Bolt you finished, at 80% power, instead
  of backfiring.
- Fireball still starts out as Fire Bolt. New tests: branches out of one join don't cross in their
  first half, no join has more than four choices, and the first glyph after a school's mark names
  the element (one fire glyph for fire spells).

## 0.3.3 (2026-12-21)

Better guidance while you learn a sigil, after your note that the tutorial should guide early
mastery better.

- The idle demo is now a walkthrough of the spell you're learning: its pieces are numbered, the
  pace dot runs each piece at par and waits at each join, and the current piece is lit with its
  arrows and name. Tap to see the next spell; the spell you last cast stays as the one shown.
- While you draw, the headline names the piece you're on ("2 of 3: Flame"), the joins on the guide
  fill in as you pass them with a soft tick (a short buzz too on Android), a pace dot runs at par,
  and your stroke turns orange then red where it drifts off the guide, with a warning at the top.
- After a try, your trace shows each piece's score, the weakest piece is named in red, and the
  headline gives one next-try hint. The walkthrough then highlights that piece. The full numbers
  (precision, speed, power, time) moved to the bottom of the screen.
- Per-piece scores cut the stroke where it reaches each join, so one piece drawn too long or too
  big shows on that piece and not the ones after it. How a cast is scored hasn't changed.

## 0.3.2 (2026-12-20)

Smoother sigils, after your note that Fireball was too intricate.

- Fireball's eight-spike burst is now one loop round the top of the flame.
- Every glyph is smooth curves inside, with sharp corners only where pieces join: Lightning Bolt is
  a swoop instead of a zigzag, Shield a rounded shield, Dispel Magic's crook curves out of its slash,
  and Warding Bond's rings and all eight school marks are curves (Evocation a flick, Abjuration a
  ward's curve).
- Fire Bolt's flame keeps its shape, but its tip and the turn at its base are now tight curves
  instead of corners, so the only sharp corners in any sigil are where its pieces join.
- A test checks that no glyph turns sharply inside.
- Par times: Fire Bolt 1.5 s, Lightning Bolt 0.9 s, Fireball 2.1 s, Shield 1.1 s, Warding Bond
  0.9 s, Dispel Magic 1.1 s.

## 0.3.1 (2026-12-20)

A better way to pick the school, after your feel test of 0.3.0.

- Each school now opens with its own short mark, drawn anywhere: Evocation a spark (up, then down
  and right), Abjuration a wall's corner (down, then right). There's no start dot to hunt for.
- Hold your finger still for a moment and the open schools' marks float above it as a reminder.
  Draw from that same press; the hold doesn't count against your speed.
- Nothing shows while you draw the mark unless you ask with a hold; once the school is clear, only
  that school's spells branch out.
- All eight schools' marks are designed now, and tests check that they all differ within their
  first third and start and end on straight stretches.
- Fire Bolt's par time is 1.5 s with its new mark.

## 0.3.0 (2026-12-20)

Milestone 3, selecting and shaping.

- A practice yard with five training dummies replaces the single-sigil sandbox.
- Six spells in two schools, picked by drawing: Evocation (Fire Bolt, Lightning Bolt, Fireball)
  opens with a stroke up, Abjuration (Shield, Warding Bond, Dispel Magic) with a stroke right.
  Faint branches show the spells that still fit as you draw, and narrow until one remains.
- Sigils are now a school opening plus a chain of glyphs joined at sharp corners, following the
  sigil compression design. Milestone 2's flame is unchanged as the flame glyph, but Fire Bolt now
  starts with Evocation's opening, so its par time is 1.4 s and its guide is about 5% smaller.
- Fire Bolt is the start of Fireball: lift after the flame for Fire Bolt, or carry on into the burst.
- A spell that casts is held for its shape: a line (Fire Bolt, Lightning Bolt, Warding Bond) or a
  circle (Fireball, Shield, Dispel Magic). A tap lets it go; the wrong shape asks again.
- Dummies take SRD dice damage times the trace's power, show floating numbers, flinch, burn and
  crackle; Shield wards soak damage, Warding Bond splits it between two dummies, Dispel Magic ends both.
- When idle, a dot traces each sigil in turn at par speed.
- Scoring is split into a shape match and a spell score; selection and shape thresholds join the
  scoring knobs in `src/core/Tuning.ts`.

## 0.2.0 (2026-12-20)

Milestone 2, the tracing sandbox.

- The app opens on Fire Bolt, a flame sigil drawn as a faint guide with a start dot, direction
  arrows and a dot that runs the stroke at par speed (1.2 s).
- Traces are scored on precision (shape after centring and scaling, with direction and stroke order
  counting) and speed (full marks at par, none at three times par).
- Four outcomes with their own effects: backfire, fizzle, clean cast and overchannel, with power from
  −0.5× to 2×.
- After each cast: precision, speed, power and time, the stroke coloured by where it strayed, and a
  streak count for casts in a row that landed.
- All scoring thresholds sit in `src/core/Tuning.ts`.
- The empty home stage from 0.1.0 is gone.

## 0.1.0 (2026-12-20)

Milestone 1, the foundation. No gameplay yet.

- Installable offline web app on GitHub Pages, built with TypeScript and Vite on the same stack as Tidy Simulator.
- Full-screen canvas sized for the screen's pixel density and safe area, in logical units where the
  short side is always 360. It shows a night-sky stage with the game's name and version.
- Touch first: no page scroll, pinch zoom, double-tap zoom or long-press menu on the canvas.
- New versions install in the background and reload when no finger is on the screen or the app is put away.
- Versioned saves with migrations that never wipe data, a first save (`profile`), and backup
  make/read/apply functions with no screen yet.
- GitHub Actions runs tests and build on pull requests and deploys `main` to Pages.
