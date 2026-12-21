import { coach, Coaching, follow, Following, joinFractions } from '../core/Coach';
import { readShape } from '../core/Shape';
import { Selector } from '../core/Select';
import { School, Sigil, SIGILS } from '../core/Sigils';
import { Spell, spellOf } from '../core/Spells';
import { pathLength, TimedPt, TraceScore } from '../core/Trace';
import { TUNING } from '../core/Tuning';
import { YardEvent, Yard } from '../core/Yard';
import {
  emptyFx,
  Fx,
  Rng,
  spawnBeam,
  spawnBlast,
  spawnBolt,
  spawnCast,
  spawnCircle,
  spawnEmber,
  spawnFloater,
  spawnHit,
  spawnLink,
  stepFx,
} from '../render/Effects';
import { practiceLayout, sigilBox, toGuide } from '../render/Practice';
import { fitView, View } from '../render/Viewport';

export type Phase = 'select' | 'shape';

/** The words at the top of the screen. */
export interface Message {
  title: string;
  detail: string;
  color: string;
}

const OUTCOME_WORDS = { backfire: 'Backfire', fizzle: 'Fizzle', clean: 'Clean cast', overchannel: 'Overchannel!' } as const;
export const OUTCOME_COLORS = { backfire: '#ff5a5a', fizzle: '#a49eb0', clean: '#ffd27a', overchannel: '#ffffff' } as const;

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** The numbers behind a trace: precision, speed, power and time. */
export function scoreLine(s: TraceScore): string {
  const power = `${s.power < 0 ? '−' : ''}${Math.abs(s.power).toFixed(1)}×`;
  return `Precision ${pct(s.precision)} · Speed ${pct(s.speed)} · Power ${power} · ${s.seconds.toFixed(1)} s`;
}

/**
 * The practice yard: pick a spell by drawing its sigil, then draw its shape onto training dummies.
 * Plain state with no DOM, so tests can drive it; App feeds it pointer positions in logical units.
 *
 * In the select phase the stroke starts with a school's mark, drawn anywhere, and narrows the known
 * sigils as it grows; holding still first floats the marks as a reminder, and the stroke then starts
 * from that same press. Lifting scores it against the sigil that fits best. A fizzle or backfire ends there. A spell that casts is held, and the next
 * stroke is its shape: a line or a circle, read and cast at the dummies. A tap lets a held spell go.
 */
export class PracticeState {
  phase: Phase = 'select';
  stroke: TimedPt[] = [];
  drawing = false;
  view: View = fitView(360, 640);
  selector: Selector;
  readonly yard = new Yard();
  fx: Fx = emptyFx();
  /** The last scored trace, its sigil and its coaching, and when it or its spell was last released (on the clock `now` uses). */
  last: { sigil: Sigil; score: TraceScore; coach: Coaching } | null = null;
  lastAt = -Infinity;
  /** Whether the screen should still show the last trace: until its spell is cast. */
  traceShown = false;
  /** The spell waiting for its shape. */
  held: { spell: Spell; score: TraceScore } | null = null;
  message: Message | null = null;
  tries = 0;
  /** Casts in a row that landed (clean or overchannel). */
  streak = 0;
  /** Seconds since anything happened, for the idle demo of each sigil. */
  idle = 0;
  /** How long the finger has held still since it went down, and whether the school marks are floating as a reminder. */
  still = 0;
  reminding = false;
  /** The spell being learned: the walkthrough shows it when idle. The last one tried, or the next one on a tap. */
  focusIndex = 0;
  /** Once the school is clear: the sigil the stroke is following, how far along it is and how far it has drifted. */
  following: (Following & { sigil: Sigil }) | null = null;
  /** The live drift when each point of the stroke was drawn, for colouring it as it goes. */
  drifts: number[] = [];
  /** Joins passed on the guide while it was followed closely; each one ticks. Counts up for the whole session. */
  ticks = 0;
  private passed = 0;
  private followedAt = 0;

  constructor(readonly known: Sigil[] = SIGILS) {
    this.selector = new Selector(known, practiceLayout(this.view).unit);
    this.resize(this.view);
  }

  resize(view: View): void {
    this.view = view;
    const L = practiceLayout(view);
    this.selector = new Selector(this.known, L.unit);
    this.yard.place(L.field.x, L.field.y, L.field.width, L.field.height);
  }

  get focus(): Sigil {
    return this.known[this.focusIndex % this.known.length]!;
  }

  /** The schools the known sigils belong to, in order: what the reminder shows. */
  get schools(): School[] {
    return [...new Set(this.known.map((s) => s.school))];
  }

  down(p: TimedPt): void {
    this.stroke = [p];
    this.drawing = true;
    this.idle = 0;
    this.still = 0;
    this.reminding = false;
    this.following = null;
    this.drifts = [0];
    this.passed = 0;
    this.followedAt = 0;
    if (this.phase === 'select') this.selector.reset();
  }

  move(p: TimedPt): void {
    if (!this.drawing) return;
    const s0 = this.stroke[0]!;
    if (this.stroke.length === 1 && Math.hypot(p.x - s0.x, p.y - s0.y) < TUNING.select.stillRadius) {
      // Still holding: the stroke starts when the finger sets off, so a pause to read the reminder costs no speed.
      s0.t = p.t;
      return;
    }
    const q = this.stroke[this.stroke.length - 1];
    if (q && Math.hypot(p.x - q.x, p.y - q.y) < 0.5) return;
    this.stroke.push(p);
    if (this.phase === 'select') {
      this.selector.feed(this.stroke);
      this.followStroke();
    }
    this.drifts.push(this.following?.drift ?? 0);
  }

  /** Once only one school is left, follows the best-fitting sigil so the screen can show where you are and where you drifted. */
  private followStroke(): void {
    const alive = this.selector.alive;
    if (new Set(alive.map((s) => s.school)).size !== 1) return;
    const drawn = pathLength(this.stroke);
    if (drawn - this.followedAt < TUNING.select.step) return;
    this.followedAt = drawn;
    const err = (s: Sigil) => this.selector.errors.get(s.id) ?? Infinity;
    const sigil = this.selector.locked ?? alive.reduce((a, b) => (err(b) < err(a) ? b : a));
    const f = follow(this.stroke, sigil, this.selector.unit);
    this.following = f && { ...f, sigil };
    if (!f) return;
    const joins = joinFractions(sigil);
    while (this.passed < joins.length && f.at >= joins[this.passed]!) {
      this.passed++;
      if (f.drift < TUNING.coach.driftOff) this.ticks++;
    }
  }

  cancel(): void {
    this.stroke = [];
    this.drifts = [];
    this.following = null;
    this.drawing = false;
    this.reminding = false;
    this.selector.reset();
  }

  /** The finger lifted. Returns what happened, for haptics: the trace's outcome, 'cast' or null. */
  release(rng: Rng, now: number): 'backfire' | 'fizzle' | 'clean' | 'overchannel' | 'cast' | 'let-go' | null {
    this.drawing = false;
    this.reminding = false;
    const stroke = this.stroke;
    return this.phase === 'select' ? this.releaseTrace(stroke, rng, now) : this.releaseShape(stroke, rng, now);
  }

  private releaseTrace(stroke: TimedPt[], rng: Rng, now: number) {
    const picked = this.selector.resolve(stroke);
    if (!picked) {
      // A tap moves the walkthrough on to the next spell.
      if (pathLength(stroke) < TUNING.coach.tapBelow) {
        this.focusIndex = (this.focusIndex + 1) % this.known.length;
        this.message = null;
        this.traceShown = false;
        this.idle = 0;
      }
      this.stroke = [];
      return null;
    }
    const { sigil, score } = picked;
    const spell = spellOf(sigil);
    const c = coach(sigil, stroke, score);
    this.last = { ...picked, coach: c };
    this.focusIndex = this.known.indexOf(sigil);
    this.lastAt = now;
    this.traceShown = true;
    this.tries++;
    const landed = score.outcome === 'clean' || score.outcome === 'overchannel';
    this.streak = landed ? this.streak + 1 : 0;
    const L = practiceLayout(this.view);
    const box = sigilBox(sigil);
    const centre = toGuide(L, { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 });
    const off = { x: stroke[0]!.x - toGuide(L, sigil.points[0]!).x, y: stroke[0]!.y - toGuide(L, sigil.points[0]!).y };
    spawnCast(this.fx, score.outcome, { x: centre.x + off.x, y: centre.y + off.y }, Math.min(1.2, ((box.maxY - box.minY) * L.unit) / 240), rng);
    if (!landed) {
      this.message = { title: `${OUTCOME_WORDS[score.outcome]}: ${spell.name}`, detail: c.hint, color: OUTCOME_COLORS[score.outcome] };
      return score.outcome;
    }
    this.held = { spell, score };
    this.phase = 'shape';
    this.message = { title: `${spell.name} · ${OUTCOME_WORDS[score.outcome]}`, detail: spell.prompt, color: OUTCOME_COLORS[score.outcome] };
    return score.outcome;
  }

  private releaseShape(stroke: TimedPt[], rng: Rng, now: number) {
    const held = this.held!;
    const { spell, score } = held;
    this.stroke = [];
    const shape = readShape(stroke);
    if (!shape) {
      this.held = null;
      this.phase = 'select';
      this.message = { title: `You let ${spell.name} go`, detail: 'Draw another spell', color: '#a49eb0' };
      return 'let-go' as const;
    }
    if (shape.kind !== spell.form) {
      this.message = { title: `${spell.name} needs a ${spell.form}`, detail: spell.prompt, color: '#ff9a4a' };
      return null;
    }
    const res = this.yard.cast(spell, shape, score.power, rng);
    if (!res.landed) {
      this.message = { title: res.text, detail: 'Tap to let it go', color: '#ff9a4a' };
      return null;
    }
    const v = res.visual!;
    if (v.kind === 'bolt') spawnBolt(this.fx, v.from, v.to, v.seconds, v.hit, score.power);
    else if (v.kind === 'beam') spawnBeam(this.fx, v.from, v.to, score.power, rng);
    else if (v.kind === 'blast') spawnBlast(this.fx, v.center, v.radius, score.power, rng);
    else if (v.kind === 'ward' || v.kind === 'dispel') spawnCircle(this.fx, v.center, v.radius, v.kind, rng);
    else spawnLink(this.fx, v.from, v.to, rng);
    this.held = null;
    this.phase = 'select';
    this.lastAt = now;
    this.traceShown = false;
    this.message = { title: res.text, detail: this.last?.coach.hint ?? scoreLine(score), color: OUTCOME_COLORS[score.outcome] };
    return 'cast' as const;
  }

  step(dt: number, rng: Rng): void {
    this.idle += dt;
    if (this.drawing && this.stroke.length === 1) {
      this.still += dt;
      if (this.phase === 'select' && this.still >= TUNING.select.remindAfter) this.reminding = true;
    }
    this.yard.step(dt);
    for (const e of this.yard.events.splice(0)) this.show(e, rng);
    for (const d of this.yard.dummies) if (d.burning > 0 && rng() < dt * 30) spawnEmber(this.fx, { x: d.x, y: d.y - 8 }, rng);
    stepFx(this.fx, dt, rng);
  }

  /** Turns what happened in the yard into numbers and sparks. */
  private show(e: YardEvent, rng: Rng): void {
    const at = (id: number) => {
      const d = this.yard.dummies[id]!;
      return { x: d.x, y: d.y - 30 };
    };
    switch (e.kind) {
      case 'damage':
        spawnFloater(this.fx, at(e.dummy), `−${e.amount}`, e.element === 'fire' ? '#ffb347' : '#b8d8ff', e.amount >= 20 ? 24 : 18);
        spawnHit(this.fx, { x: this.yard.dummies[e.dummy]!.x, y: this.yard.dummies[e.dummy]!.y }, e.element, rng);
        break;
      case 'absorbed':
        spawnFloater(this.fx, { ...at(e.dummy), y: at(e.dummy).y - 18 }, `${e.amount} blocked`, '#7ad7ff', 14);
        break;
      case 'ward-broken':
        spawnHit(this.fx, at(e.dummy), 'ward', rng);
        break;
      case 'warded':
        spawnFloater(this.fx, at(e.dummy), `Ward ${e.amount}`, '#7ad7ff', 15);
        break;
      case 'bonded':
        spawnFloater(this.fx, at(e.a), 'Bonded', '#c9a8ff', 14);
        spawnFloater(this.fx, at(e.b), 'Bonded', '#c9a8ff', 14);
        break;
      case 'dispelled':
        spawnFloater(this.fx, at(e.dummy), 'Dispelled', '#c9a8ff', 14);
        break;
    }
  }

  /** How long the finger has drawn, in logical units (for the screen's hints). */
  get drawn(): number {
    return pathLength(this.stroke);
  }
}
