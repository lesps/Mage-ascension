import { LessonsSave } from '../meta/LessonsSave';
import { MasterySave } from '../meta/MasterySave';
import { Profile } from '../meta/Profile';
import { Store } from '../meta/Store';
import { TimedPt } from '../core/Trace';
import { COLORS, drawPractice } from '../render/Practice';
import { fitView, Insets, NO_INSETS, toView, View } from '../render/Viewport';
import { PracticeState } from './Practice';
import { Updates } from './Updates';

declare const __APP_VERSION__: string;

/**
 * Owns the canvas, sizing, input and the frame loop. For now its one screen is the practice yard.
 * Drawing happens in logical units (see Viewport): the short side of the screen is always 360.
 */
export class App {
  private readonly ctx: CanvasRenderingContext2D;
  private view: View = fitView(1, 1);
  private readonly fingers = new Set<number>();
  private readonly practice = new PracticeState();
  /** The finger that is tracing; other fingers are ignored until it lifts. */
  private tracer: number | null = null;
  private lastFrame = 0;
  /** Sound for the tick at each join; made on the first touch, since browsers only allow sound after one. */
  private audio: AudioContext | null = null;
  private heardTicks = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly store: Store,
    private readonly updates: Updates,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  start(): void {
    Profile.open(this.store, new Date());
    this.practice.setProgress(MasterySave.load(this.store), LessonsSave.load(this.store));
    this.practice.onMastery = (m) => MasterySave.save(this.store, m);
    this.practice.onLessons = (p) => LessonsSave.save(this.store, p);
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
      this.wakeAudio();
      if (this.tracer === null) {
        this.tracer = e.pointerId;
        this.practice.down(at(e));
      }
    });
    c.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.tracer) return;
      // A phone reports more points than it fires events for; take them all for a smooth stroke.
      const all = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      for (const p of all.length ? all : [e]) this.practice.move(at(p));
      if (this.practice.ticks > this.heardTicks) this.tick();
      this.heardTicks = this.practice.ticks;
    });
    const lift = (e: PointerEvent, scored: boolean) => {
      this.fingers.delete(e.pointerId);
      if (e.pointerId === this.tracer) {
        this.tracer = null;
        if (scored) {
          this.practice.move(at(e));
          const r = this.practice.release(Math.random, performance.now());
          if (r === 'backfire') navigator.vibrate?.([30, 40, 60]);
          else if (r === 'clean' || r === 'overchannel' || r === 'cast') navigator.vibrate?.(20);
        } else this.practice.cancel();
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

  private wakeAudio(): void {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!this.audio && Ctx) this.audio = new Ctx();
    if (this.audio?.state === 'suspended') void this.audio.resume();
  }

  /** A short, soft tick as the stroke passes a join on the guide, so the rhythm of a sigil can be heard. iPhones can't vibrate from a web page; Android does both. */
  private tick(): void {
    navigator.vibrate?.(8);
    const a = this.audio;
    if (!a) return;
    const t = a.currentTime;
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1320, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    osc.connect(gain).connect(a.destination);
    osc.start(t);
    osc.stop(t + 0.08);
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
    this.practice.resize(this.view);
    if (!this.lastFrame) {
      this.lastFrame = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    }
  }

  /** Runs every frame: the guide's pace dot, the dummies and cast effects are always moving. The browser pauses it when hidden. */
  private frame(now: number): void {
    const dt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.practice.step(dt, Math.random);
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
    drawPractice(ctx, v, this.practice, now, __APP_VERSION__);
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
