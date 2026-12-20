# Changelog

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
