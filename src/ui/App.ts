import { Profile } from '../meta/Profile';
import { Store } from '../meta/Store';
import { SANDBOX_SIGIL } from '../core/Sigils';
import { TimedPt } from '../core/Trace';
import { COLORS, drawSandbox } from '../render/Sandbox';
import { fitView, Insets, NO_INSETS, toView, View } from '../render/Viewport';
import { SandboxState } from './Sandbox';
import { Updates } from './Updates';

declare const __APP_VERSION__: string;

/**
 * Owns the canvas, sizing, input and the frame loop. For now its one screen is the tracing sandbox.
 * Drawing happens in logical units (see Viewport): the short side of the screen is always 360.
 */
export class App {
  private readonly ctx: CanvasRenderingContext2D;
  private view: View = fitView(1, 1);
  private readonly fingers = new Set<number>();
  private readonly sandbox = new SandboxState(SANDBOX_SIGIL);
  /** The finger that is tracing; other fingers are ignored until it lifts. */
  private tracer: number | null = null;
  private lastFrame = 0;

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
    const at = (e: PointerEvent): TimedPt => ({ ...toView(this.view, e.clientX, e.clientY), t: e.timeStamp });
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      c.setPointerCapture(e.pointerId);
      this.fingers.add(e.pointerId);
      if (this.tracer === null) {
        this.tracer = e.pointerId;
        this.sandbox.down(at(e));
      }
    });
    c.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.tracer) return;
      // A phone reports more points than it fires events for; take them all for a smooth stroke.
      const all = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      for (const p of all.length ? all : [e]) this.sandbox.move(at(p));
    });
    const lift = (e: PointerEvent, scored: boolean) => {
      this.fingers.delete(e.pointerId);
      if (e.pointerId === this.tracer) {
        this.tracer = null;
        if (scored) {
          this.sandbox.move(at(e));
          const s = this.sandbox.release(this.sandbox.stroke, Math.random, performance.now());
          if (s && s.outcome !== 'fizzle') navigator.vibrate?.(s.outcome === 'backfire' ? [30, 40, 60] : 20);
        } else this.sandbox.cancel();
      }
      this.calmUpdate();
    };
    c.addEventListener('pointerup', (e) => lift(e, true));
    c.addEventListener('pointercancel', (e) => lift(e, false));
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
    this.sandbox.view = this.view;
    if (!this.lastFrame) {
      this.lastFrame = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    }
  }

  /** Runs every frame: the guide's pace dot and cast effects are always moving. The browser pauses it when hidden. */
  private frame(now: number): void {
    const dt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.sandbox.step(dt, Math.random);
    this.render(now);
    requestAnimationFrame((t) => this.frame(t));
  }

  private render(now: number): void {
    const { ctx, view: v } = this;
    const dpr = this.canvas.width / Math.max(1, innerWidth);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.sky;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.x, dpr * v.y);
    drawSandbox(ctx, v, this.sandbox, now, __APP_VERSION__);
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
