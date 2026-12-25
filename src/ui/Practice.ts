import { coach, Coaching, follow, Following, joinFractions, pieceName } from '../core/Coach';
import { currentLesson, freshLessons, goodTry, isPiece, Lesson, LESSONS, LessonProgress, pieceSigil, yardSpells } from '../core/Lessons';
import { readShape, Shape } from '../core/Shape';
import { Branch, selectionTree, Selector, Shared, sharedPath, TreeNode } from '../core/Select';
import { School, Sigil, SIGILS } from '../core/Sigils';
import { isAimed, Spell, spellOf } from '../core/Spells';
import { landed, pathLength, Pt, scoreTrace, TimedPt, TraceScore } from '../core/Trace';
import { freshMastery, Mastery, record, rulesFor, Stage, STAGE_NAMES, spellStage } from '../core/Mastery';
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
  spawnMuzzle,
  stepFx,
} from '../render/Effects';
import { lessonSpots, practiceLayout, sigilBox, toGuide } from '../render/Practice';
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
  if (s.learning) return `Learning · Precision ${pct(s.precision)} · Power ${power} · ${s.seconds.toFixed(1)} s`;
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
  /** Once the school is clear: the path the spells still in the running share (see `sharedPath`). */
  shared: Shared | null = null;
  /** The sigil the stroke is following (the shared path), how far along it is and how far it has drifted. */
  following: (Following & { sigil: Sigil }) | null = null;
  /** While aiming a held projectile: from your mage to where your finger is, what it would hit, and where it would stop. */
  aim: { from: Pt; finger: Pt; to: Pt; hits: number[] } | null = null;
  /** How far your mage was knocked back by the last spell it fired, easing back to nothing. */
  kick: Pt = { x: 0, y: 0 };
  /** Effects that go off later: Fireball bursting when its streak arrives. */
  private later: { in: number; center: Pt; radius: number; power: number }[] = [];
  /** Whether the finger has paused at a join long enough to float the choices that come next. */
  choosing = false;
  private anchor: Pt | null = null;
  private tree: TreeNode;
  /** The live drift when each point of the stroke was drawn, for colouring it as it goes. */
  drifts: number[] = [];
  /** Joins passed on the guide while it was followed closely; each one ticks. Counts up for the whole session. */
  ticks = 0;
  private passed = 0;
  private followedAt = 0;

  /** Glyphs moved up a stage by the last trace, for the words after the cast. */
  promoted: { name: string; stage: Stage }[] = [];
  /** Called whenever a trace changes the mastery, so it can be saved. */
  onMastery: ((m: Mastery) => void) | null = null;

  /** Called whenever the lessons move on, so they can be saved. */
  onLessons: ((p: LessonProgress) => void) | null = null;
  /** The piece being drilled on its own, and the spell the walkthrough showed before. */
  drill: { sigil: Sigil; back: Sigil } | null = null;
  /** The spells the yard knows right now: the lesson's, the drilled piece, or the open yard's. */
  known: Sigil[];
  /** The furthest the finger has moved from where it went down, for telling a drag from a tap. */
  private reach = 0;
  /** Whether the last aim was dragged into place, for the aiming lesson. */
  private dragged = false;
  private pressedCorner = false;

  /** `all` is every spell the open yard can hold; lessons start where `lessons` says (skipped by default). */
  constructor(
    readonly all: Sigil[] = SIGILS,
    public mastery: Mastery = freshMastery(),
    public lessons: LessonProgress = { step: LESSONS.length, good: 0, skipped: true },
  ) {
    this.known = this.spellsNow();
    this.tree = selectionTree(this.known);
    this.selector = this.makeSelector(practiceLayout(this.view).unit);
    this.resize(this.view);
  }

  /** The lesson you're on, if any. */
  get lesson(): Lesson | null {
    return currentLesson(this.lessons);
  }

  private spellsNow(): Sigil[] {
    if (this.drill) return [this.drill.sigil];
    if (this.lesson) return this.lesson.known;
    if (this.lessons.skipped) return this.all;
    return yardSpells(this.lessons, this.mastery).filter((s) => this.all.includes(s));
  }

  /** Loads saved progress, as the app starts. */
  setProgress(mastery: Mastery, lessons: LessonProgress): void {
    this.mastery = mastery;
    this.lessons = lessons;
    this.refresh();
  }

  /** Brings the known spells, the walkthrough and the dummies in line with the lessons, the drill and the mastery. */
  private refresh(): void {
    const before = this.focus;
    const next = this.spellsNow();
    if (next.length !== this.known.length || next.some((s, i) => s !== this.known[i])) {
      this.known = next;
      this.tree = selectionTree(next);
      this.selector = this.makeSelector(practiceLayout(this.view).unit);
      const keep = next.indexOf(before);
      this.focusIndex = keep >= 0 ? keep : 0;
    }
    this.placeDummies();
  }

  private placeDummies(): void {
    const L = practiceLayout(this.view);
    this.yard.place(L.field.x, L.field.y, L.field.width, L.field.height);
    // During lessons the dummies stand clear of the guide, so you can see what you draw.
    if (this.lesson) this.yard.arrange(lessonSpots(L, [this.lesson.sigil], this.yard.mage, this.yard.dummies.length));
  }

  private setLessons(p: LessonProgress): void {
    this.lessons = p;
    this.onLessons?.(p);
    this.refresh();
  }

  /** What the button in the corner does: skip the lessons, end a drill, or start the lessons again. */
  get corner(): { action: 'skip' | 'done' | 'lessons'; label: string } {
    if (this.drill) return { action: 'done', label: 'Done' };
    if (this.lesson) return { action: 'skip', label: 'Skip lessons' };
    return { action: 'lessons', label: 'Lessons' };
  }

  private pressCorner(rng: Rng): null {
    const action = this.corner.action;
    this.message = null;
    this.traceShown = false;
    if (action === 'done') {
      const back = this.drill!.back;
      this.drill = null;
      this.refresh();
      this.focusIndex = Math.max(0, this.known.indexOf(back));
    } else if (action === 'skip') {
      this.setLessons({ ...this.lessons, skipped: true });
      this.message = { title: 'Lessons skipped', detail: 'Every spell is open. Lessons are in the corner', color: '#a49eb0' };
    } else {
      this.setLessons(freshLessons());
    }
    void rng;
    return null;
  }

  /** Drills one piece of the spell being learned, on its own. */
  private startDrill(k: number): void {
    const back = this.focus;
    this.drill = { sigil: pieceSigil(back, k), back };
    this.refresh();
    this.focusIndex = 0;
  }

  private makeSelector(unit: number): Selector {
    const sel = new Selector(this.known, unit);
    sel.rulesFor = (s) => rulesFor(this.stageOf(s));
    return sel;
  }

  /** A spell's mastery stage: its least practised piece's. */
  stageOf(s: Sigil): Stage {
    return spellStage(this.mastery, s);
  }

  resize(view: View): void {
    this.view = view;
    const L = practiceLayout(view);
    this.selector = this.makeSelector(L.unit);
    this.placeDummies();
  }

  get focus(): Sigil {
    if (!this.drill && this.lesson) return this.lesson.sigil;
    return this.known[this.focusIndex % this.known.length]!;
  }

  /** True once the stroke has reached the end of the shared path and a choice comes next. */
  get atFork(): boolean {
    return !!this.following && !!this.shared?.node.branches.length && this.following.at >= TUNING.coach.forkAt;
  }

  /**
   * What can come next from the end of the shared path: lifting there (when a spell ends there) and
   * each branch, labelled with the spells still in the running it leads to.
   */
  get choices(): { label: string; branch: Branch | null }[] {
    const sh = this.shared;
    if (!sh) return [];
    const alive = this.selector.alive;
    const out: { label: string; branch: Branch | null }[] = [];
    const branches = sh.node.branches.filter((b) => b.node.sigils.some((s) => alive.includes(s)));
    if (!branches.length) return out;
    if (sh.ends) out.push({ label: `Lift: ${sh.ends.name}`, branch: null });
    for (const b of branches) out.push({ label: b.node.sigils.filter((s) => alive.includes(s)).map((s) => s.name).join(' · '), branch: b });
    return out;
  }

  /** The schools the known sigils belong to, in order: what the reminder shows. */
  get schools(): School[] {
    return [...new Set(this.known.map((s) => s.school))];
  }

  down(p: TimedPt): void {
    const c = practiceLayout(this.view).corner;
    this.pressedCorner = this.phase === 'select' && p.x >= c.x && p.x <= c.x + c.width && p.y >= c.y && p.y <= c.y + c.height;
    this.reach = 0;
    this.stroke = [p];
    this.drawing = true;
    this.idle = 0;
    this.still = 0;
    this.reminding = false;
    this.following = null;
    this.shared = null;
    this.choosing = false;
    this.anchor = p;
    this.drifts = [0];
    this.passed = 0;
    this.followedAt = 0;
    if (this.phase === 'select') this.selector.reset();
    this.aimAt(p);
  }

  /** The held spell is a projectile: you aim it from your mage. */
  get aiming(): boolean {
    return this.phase === 'shape' && !!this.held && isAimed(this.held.spell);
  }

  /** Points the held projectile from your mage at the finger, unless the finger is on your mage (where lifting lets it go). */
  private aimAt(p: Pt): void {
    if (!this.aiming) {
      this.aim = null;
      return;
    }
    const from = this.yard.mage;
    if (Math.hypot(p.x - from.x, p.y - from.y) < TUNING.aim.letGo) {
      this.aim = null;
      return;
    }
    const finger = { x: p.x, y: p.y };
    this.aim = { from, finger, ...this.yard.preview(this.held!.spell, { kind: 'line', from, to: finger }) };
  }

  move(p: TimedPt): void {
    if (!this.drawing) return;
    const s0 = this.stroke[0]!;
    if (this.stroke.length === 1 && Math.hypot(p.x - s0.x, p.y - s0.y) < TUNING.select.stillRadius) {
      // Still holding: the stroke starts when the finger sets off, so a pause to read the reminder costs no speed.
      s0.t = p.t;
      return;
    }
    this.reach = Math.max(this.reach, Math.hypot(p.x - s0.x, p.y - s0.y));
    if (this.aiming) this.aimAt(p);
    const q = this.stroke[this.stroke.length - 1];
    if (q && Math.hypot(p.x - q.x, p.y - q.y) < 0.5) return;
    this.stroke.push(p);
    if (!this.anchor || Math.hypot(p.x - this.anchor.x, p.y - this.anchor.y) >= TUNING.select.stillRadius) {
      this.anchor = p;
      this.still = 0;
      this.choosing = false;
    }
    if (this.phase === 'select') {
      this.selector.feed(this.stroke);
      this.followStroke();
    }
    this.drifts.push(this.following?.drift ?? 0);
  }

  /**
   * Once only one school is left, follows the path the spells still in the running share, so the
   * screen can show where you are and where you drifted. The path only changes as spells drop out,
   * and only ever to a longer one, so it never flips back and forth.
   */
  private followStroke(): void {
    const sh = sharedPath(this.tree, this.selector.alive);
    if (!sh) return;
    const drawn = pathLength(this.stroke);
    if (sh === this.shared || sh.sigil === this.shared?.sigil) {
      if (drawn - this.followedAt < TUNING.select.step) return;
    }
    this.shared = sh;
    this.followedAt = drawn;
    const f = follow(this.stroke, sh.sigil, this.selector.unit);
    if (!f) {
      this.following = null;
      return;
    }
    // At a fork the stroke heads off down a branch the shared path doesn't have yet: that's choosing, not drifting.
    this.following = { ...f, drift: this.atForkFor(sh, f.at) ? 0 : f.drift, sigil: sh.sigil };
    const joins = [...joinFractions(sh.sigil), ...(sh.node.branches.length ? [1] : [])];
    const done = joins.filter((j) => f.at >= j - TUNING.coach.joinSlack).length;
    while (this.passed < done) {
      this.passed++;
      if (f.drift < TUNING.coach.driftOff) this.ticks++;
    }
  }

  private atForkFor(sh: Shared, at: number): boolean {
    return sh.node.branches.length > 0 && at >= TUNING.coach.forkAt;
  }

  cancel(): void {
    this.stroke = [];
    this.drifts = [];
    this.following = null;
    this.shared = null;
    this.choosing = false;
    this.drawing = false;
    this.reminding = false;
    this.selector.reset();
  }

  /** The finger lifted. Returns what happened, for haptics: the trace's outcome, 'cast' or null. */
  release(rng: Rng, now: number): 'backfire' | 'fizzle' | 'clean' | 'overchannel' | 'cast' | 'let-go' | 'cancel' | null {
    this.drawing = false;
    this.reminding = false;
    const stroke = this.stroke;
    if (this.pressedCorner && pathLength(stroke) < TUNING.coach.tapBelow) {
      this.stroke = [];
      return this.pressCorner(rng);
    }
    if (this.aiming) return this.releaseAim(rng, now);
    return this.phase === 'select' ? this.releaseTrace(stroke, rng, now) : this.releaseShape(stroke, rng, now);
  }

  private releaseTrace(stroke: TimedPt[], rng: Rng, now: number) {
    // Lifting with only a school's mark drawn, before any branch after it, casts nothing.
    const sh = sharedPath(this.tree, this.selector.alive);
    const open = sh ? sh.node.branches.filter((b) => b.node.sigils.some((s) => this.selector.alive.includes(s))).length : 0;
    if (sh && !sh.ends && open > 1) {
      this.stroke = [];
      this.message = { title: 'Cancelled', detail: 'Lift after a whole spell to cast it', color: '#a49eb0' };
      return 'cancel' as const;
    }
    const picked = this.selector.resolve(stroke);
    if (!picked) {
      // A tap on a piece of the walkthrough drills that piece; anywhere else it shows the next spell.
      if (pathLength(stroke) < TUNING.coach.tapBelow) {
        const k = isPiece(this.focus) ? -1 : this.pieceAt(stroke[0]!);
        if (k >= 0) this.startDrill(k);
        else if (!this.lesson || this.drill) this.focusIndex = (this.focusIndex + 1) % this.known.length;
        this.message = null;
        this.traceShown = false;
        this.idle = 0;
      }
      this.stroke = [];
      return null;
    }
    const { sigil, score, unfinished } = picked;
    if (!isPiece(sigil) && this.onlyTheMark(picked.stroke, sigil)) {
      this.stroke = [];
      this.message = { title: 'Cancelled', detail: 'Lift after a whole spell to cast it', color: '#a49eb0' };
      return 'cancel' as const;
    }
    const c = coach(sigil, picked.stroke, score, TUNING, rulesFor(this.stageOf(sigil)).lane);
    this.last = { sigil, score, coach: c };
    const counted = record(this.mastery, c.pieces);
    this.promoted = counted.promoted;
    if (Object.keys(counted.mastery.clean).some((k) => counted.mastery.clean[k] !== this.mastery.clean[k])) {
      this.mastery = counted.mastery;
      this.onMastery?.(this.mastery);
      // Memorising Fireball after the lessons opens Meteor Swarm.
      if (!this.drill && !this.lesson) this.refresh();
    }
    this.focusIndex = this.known.indexOf(sigil);
    this.lastAt = now;
    this.traceShown = true;
    this.tries++;
    this.streak = landed(score) ? this.streak + 1 : 0;
    if (isPiece(sigil)) return this.releasePiece(sigil, score, c);
    const spell = spellOf(sigil);
    const L = practiceLayout(this.view);
    const box = sigilBox(sigil);
    const centre = toGuide(L, { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 });
    const off = { x: stroke[0]!.x - toGuide(L, sigil.points[0]!).x, y: stroke[0]!.y - toGuide(L, sigil.points[0]!).y };
    spawnCast(this.fx, score.outcome, { x: centre.x + off.x, y: centre.y + off.y }, Math.min(1.2, ((box.maxY - box.minY) * L.unit) / 240), rng);
    if (score.outcome === 'fizzle' || score.outcome === 'backfire') {
      this.message = { title: `${OUTCOME_WORDS[score.outcome]}: ${spell.name}`, detail: this.promotedText() ?? c.hint, color: OUTCOME_COLORS[score.outcome] };
      return score.outcome;
    }
    this.held = { spell, score };
    this.phase = 'shape';
    const how = score.learning ? `Learning cast, ${Math.round(score.power * 100)}% power` : OUTCOME_WORDS[score.outcome];
    const title = unfinished ? `${spell.name} · ${unfinished.name} unfinished` : `${spell.name} · ${how}`;
    this.message = { title, detail: spell.prompt, color: OUTCOME_COLORS[score.outcome] };
    return score.outcome;
  }

  /** The index of the walkthrough piece nearest a tap, if the tap is on one. */
  private pieceAt(at: Pt): number {
    const L = practiceLayout(this.view);
    const s = this.focus;
    let best = { k: -1, d: TUNING.lessons.pieceReach };
    s.pieces.forEach((piece, k) => {
      for (const q of s.points.slice(piece.from, piece.to + 1)) {
        const g = toGuide(L, q);
        const d = Math.hypot(g.x - at.x, g.y - at.y);
        if (d < best.d) best = { k, d };
      }
    });
    return best.k;
  }

  /** True when the stroke is only the school's mark: it fits the mark on its own better than the whole spell. */
  private onlyTheMark(stroke: TimedPt[], sigil: Sigil): boolean {
    if (sigil.pieces.length < 2) return false;
    const mark = scoreTrace(stroke, pieceSigil(sigil, 0));
    const whole = scoreTrace(stroke, sigil);
    return !!mark && !!whole && mark.precision >= TUNING.fizzleBelow && mark.precision > whole.precision;
  }

  /** A piece traced on its own, in a lesson or a drill: scored and counted toward its glyph, with nothing to cast. */
  private releasePiece(sigil: Sigil, score: TraceScore, c: Coaching) {
    const name = pieceName(sigil.pieces[0]!);
    const clean = c.pieces.every((p) => p.precision >= TUNING.mastery.cleanPiece);
    let detail = this.promotedText() ?? c.hint;
    if (this.lesson?.goal === 'trace' && !this.drill && clean) detail = this.lessonGood() ?? detail;
    this.promoted = [];
    this.message = { title: `${name} ${Math.round(c.weakest.precision * 100)}%${clean ? ' · clean' : ''}`, detail, color: clean ? OUTCOME_COLORS.clean : OUTCOME_COLORS.fizzle };
    return score.outcome;
  }

  /** Counts a good try in the lesson; returns the words to show for it. */
  private lessonGood(): string | null {
    const lesson = this.lesson;
    if (!lesson) return null;
    const { progress, passed } = goodTry(this.lessons);
    this.setLessons(progress);
    if (!passed) return `Good! ${progress.good} of ${TUNING.lessons.passAfter}`;
    const next = this.lesson;
    if (next) return `Lesson passed! Next: ${next.title}`;
    return 'Lessons done. Every spell but Meteor Swarm is open';
  }

  /** Lifting while aiming: fire from your mage at where the finger is, or let the spell go when the finger is on your mage. */
  private releaseAim(rng: Rng, now: number) {
    const held = this.held!;
    const aim = this.aim;
    this.dragged = this.reach >= TUNING.lessons.dragAtLeast;
    this.aim = null;
    this.stroke = [];
    if (!aim) {
      this.held = null;
      this.phase = 'select';
      this.message = { title: `You let ${held.spell.name} go`, detail: 'Draw another spell', color: '#a49eb0' };
      return 'let-go' as const;
    }
    return this.land(held, { kind: 'line', from: aim.from, to: aim.finger }, rng, now);
  }

  private releaseShape(stroke: TimedPt[], rng: Rng, now: number) {
    const held = this.held!;
    const { spell } = held;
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
    return this.land(held, shape, rng, now);
  }

  /** Casts the held spell with its shape and shows it going off. Projectiles and Fireball leave from your mage. */
  private land(held: { spell: Spell; score: TraceScore }, shape: Shape, rng: Rng, now: number) {
    const { spell, score } = held;
    const mage = this.yard.mage;
    const meteors = spell.effect.kind === 'blast' ? (spell.effect.meteors ?? 0) : 0;
    // Meteors fall from the sky above the field; everything else leaves from your mage.
    const sky = shape.kind === 'circle' ? { x: shape.center.x, y: this.yard.bounds.y - 80 } : mage;
    const res = this.yard.cast(spell, shape, score.power, rng, { from: meteors ? sky : mage });
    if (!res.landed) {
      this.message = { title: res.text, detail: 'Tap to let it go', color: '#ff9a4a' };
      return null;
    }
    const v = res.visual!;
    const fire = (to: Pt, colors: 'fire' | 'spark') => {
      const ang = Math.atan2(to.y - mage.y, to.x - mage.x);
      spawnMuzzle(this.fx, staffTip(mage), ang, colors, rng);
      this.kick = { x: -Math.cos(ang) * 7, y: -Math.sin(ang) * 7 };
    };
    if (v.kind === 'bolt') {
      fire(v.to, 'fire');
      spawnBolt(this.fx, staffTip(v.from), v.to, v.seconds, v.hit, score.power);
    } else if (v.kind === 'beam') {
      fire(v.to, 'spark');
      spawnBeam(this.fx, staffTip(v.from), v.to, score.power, rng);
    } else if (v.kind === 'blast' && meteors && v.seconds) {
      // Your mage calls them down, and they strike round the circle one after another.
      spawnMuzzle(this.fx, staffTip(mage), -Math.PI / 2, 'fire', rng);
      for (let i = 0; i < meteors; i++) {
        const a = (i / meteors) * Math.PI * 2 + 0.6;
        const at = { x: v.center.x + Math.cos(a) * v.radius * 0.5, y: v.center.y + Math.sin(a) * v.radius * 0.5 };
        const from = { x: at.x - 60 + i * 30, y: this.yard.bounds.y - 80 };
        const seconds = v.seconds * (0.8 + 0.15 * i);
        spawnBolt(this.fx, from, at, seconds, false, score.power * 1.3);
        this.later.push({ in: seconds, center: at, radius: v.radius * 0.6, power: score.power });
      }
    } else if (v.kind === 'blast') {
      if (v.from && v.seconds) {
        fire(v.center, 'fire');
        spawnBolt(this.fx, staffTip(v.from), v.center, v.seconds, false, score.power);
        this.later.push({ in: v.seconds, center: v.center, radius: v.radius, power: score.power });
      } else spawnBlast(this.fx, v.center, v.radius, score.power, rng);
    } else if (v.kind === 'ward' || v.kind === 'dispel') spawnCircle(this.fx, v.center, v.radius, v.kind, rng);
    else spawnLink(this.fx, v.from, v.to, rng);
    this.held = null;
    this.phase = 'select';
    this.lastAt = now;
    this.traceShown = false;
    const lesson = this.lesson;
    const hit = v.kind === 'bolt' && v.hit;
    const good =
      !!lesson &&
      spell.sigil === lesson.sigil &&
      (lesson.goal === 'cast' || (lesson.goal === 'fire' && hit) || (lesson.goal === 'aim' && hit && this.dragged && shape.kind === 'line'));
    const words = (good ? this.lessonGood() : null) ?? this.promotedText() ?? this.last?.coach.hint ?? scoreLine(score);
    this.message = { title: res.text, detail: words, color: OUTCOME_COLORS[score.outcome] };
    this.promoted = [];
    return 'cast' as const;
  }

  step(dt: number, rng: Rng): void {
    this.idle += dt;
    if (this.drawing) {
      this.still += dt;
      if (this.phase === 'select' && this.still >= TUNING.select.remindAfter) {
        if (this.stroke.length === 1) this.reminding = true;
        else if (this.atFork && this.selector.alive.length > 1) this.choosing = true;
      }
    }
    this.yard.step(dt);
    for (const l of this.later) l.in -= dt;
    for (const l of this.later.filter((x) => x.in <= 0)) spawnBlast(this.fx, l.center, l.radius, l.power, rng);
    this.later = this.later.filter((x) => x.in > 0);
    const ease = Math.exp(-dt * 12);
    this.kick = { x: this.kick.x * ease, y: this.kick.y * ease };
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

  /** "Flame now Practised", for glyphs the last trace moved up a stage. */
  private promotedText(): string | null {
    if (!this.promoted.length) return null;
    const names = this.promoted.map((p) => p.name);
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]!;
    return `${list} now ${STAGE_NAMES[this.promoted[this.promoted.length - 1]!.stage]}!`;
  }

  /** How long the finger has drawn, in logical units (for the screen's hints). */
  get drawn(): number {
    return pathLength(this.stroke);
  }
}

/** Where spells leave your mage: the tip of the staff, held up and to the right. */
export const staffTip = (mage: Pt): Pt => ({ x: mage.x + 13, y: mage.y - 24 });
