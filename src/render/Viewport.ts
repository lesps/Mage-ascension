export interface Point {
  x: number;
  y: number;
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** The short side of the screen is always this many logical units, in portrait or landscape. */
export const SHORT_SIDE = 360;

/**
 * Where the game's logical space sits on the screen. It fills the safe area (clear of the notch,
 * status bar and home bar), `scale` CSS pixels per unit, with its top-left at (x, y) in CSS pixels.
 * `width` and `height` are the logical size; the shorter of the two is SHORT_SIDE.
 */
export interface View {
  scale: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function fitView(w: number, h: number, inset: Insets = NO_INSETS): View {
  const aw = Math.max(1, w - inset.left - inset.right);
  const ah = Math.max(1, h - inset.top - inset.bottom);
  const scale = Math.min(aw, ah) / SHORT_SIDE;
  return { scale, x: inset.left, y: inset.top, width: aw / scale, height: ah / scale };
}

/** A point in CSS pixels (as a pointer event gives it) in logical units. */
export function toView(v: View, px: number, py: number): Point {
  return { x: (px - v.x) / v.scale, y: (py - v.y) / v.scale };
}
