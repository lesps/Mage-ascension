import { Profile } from '../meta/Profile';
import { Store } from '../meta/Store';
import { drawHome } from '../render/Home';
import { fitView, Insets, NO_INSETS, View } from '../render/Viewport';
import { Updates } from './Updates';

declare const __APP_VERSION__: string;

/**
 * Owns the canvas, sizing and input. For now it draws the empty stage; screens come later.
 * Drawing happens in logical units (see Viewport): the short side of the screen is always 360.
 */
export class App {
  private readonly ctx: CanvasRenderingContext2D;
  private view: View = fitView(1, 1);
  private readonly fingers = new Set<number>();
  private frameAsked = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly store: Store,
    private readonly updates: Updates,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  start(): void {
    Profile.open(this.store, new Date());
    const relayout = () => this.resize();
    addEventListener('resize', relayout);
    visualViewport?.addEventListener('resize', relayout);
    this.resize();

    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      c.setPointerCapture(e.pointerId);
      this.fingers.add(e.pointerId);
    });
    const lift = (e: PointerEvent) => {
      this.fingers.delete(e.pointerId);
      this.calmUpdate();
    };
    c.addEventListener('pointerup', lift);
    c.addEventListener('pointercancel', lift);
    // Touch first: no long-press menu, no double-tap or pinch zoom (Safari ignores user-scalable=no).
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    for (const type of ['gesturestart', 'gesturechange', 'dblclick'])
      document.addEventListener(type, (e) => e.preventDefault(), { passive: false });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.updates.applyNow();
    });
    this.updates.listen(() => this.calmUpdate());
  }

  /** A waiting update reloads only when no finger is on the screen. Later: never mid-fight. */
  private calmUpdate(): void {
    if (this.fingers.size === 0) this.updates.applyNow();
  }

  private resize(): void {
    const w = innerWidth;
    const h = innerHeight;
    const dpr = devicePixelRatio || 1;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.view = fitView(w, h, this.safeArea());
    this.redraw();
  }

  private redraw(): void {
    if (this.frameAsked) return;
    this.frameAsked = true;
    requestAnimationFrame(() => {
      this.frameAsked = false;
      this.render();
    });
  }

  private render(): void {
    const { ctx, view: v } = this;
    const dpr = this.canvas.width / Math.max(1, innerWidth);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#14102a';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.x, dpr * v.y);
    drawHome(ctx, v, __APP_VERSION__);
  }

  private insetProbe: HTMLElement | null = null;

  /** The phone's safe-area insets (notch, status bar, home bar), read from CSS env(). */
  private safeArea(): Insets {
    if (typeof getComputedStyle !== 'function') return NO_INSETS;
    if (!this.insetProbe) {
      const d = document.createElement('div');
      d.style.cssText =
        'position:fixed;inset:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
      document.body.append(d);
      this.insetProbe = d;
    }
    const cs = getComputedStyle(this.insetProbe);
    const px = (s: string) => parseFloat(s) || 0;
    return { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
  }
}
