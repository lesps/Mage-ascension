# Changelog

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
