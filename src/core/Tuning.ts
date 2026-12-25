/**
 * Every knob for trace scoring, in one place, so feel can be tuned after play.
 * Distances are in normalized shape units: the stroke and the template are both centred and scaled
 * so their root-mean-square radius is 1 (see `normalize` in Trace.ts).
 */
export const TUNING = {
  /** Points each stroke is resampled to before comparing it with the template. */
  samples: 64,
  /** Strokes shorter than this many logical units are taps or scratches, not casts. */
  minStrokeLength: 60,
  precision: {
    /** Average distance from the template that still counts as perfect (finger wobble). */
    perfectBelow: 0.05,
    /** Average distance at which precision reaches 0. */
    zeroAt: 0.4,
  },
  speed: {
    /** Tracing at the sigil's par time or faster gives full speed marks; this many times par gives none. */
    slowFactor: 3,
  },
  /** How much precision counts in a trace's quality; speed makes up the rest. */
  precisionWeight: 0.75,
  /** Below this precision the spell backfires, whatever the speed. */
  backfireBelow: 0.2,
  /** Below this precision the spell fizzles, whatever the speed. */
  fizzleBelow: 0.5,
  /** Quality needed to cast at all. */
  cleanAt: 0.55,
  /** Quality needed to overchannel... */
  overchannelAt: 0.88,
  /** ...and precision needed too, so speed alone can't overchannel a rough trace. */
  overchannelPrecision: 0.88,
  /** Spell power as a multiple of the spell's written power. */
  power: { backfire: -0.5, cleanMin: 0.8, cleanMax: 1.2, overMin: 1.5, overMax: 2 },
  /** Picking a spell by drawing it: how the stroke so far narrows the known sigils (see Select.ts). */
  select: {
    /** Nothing drops until the stroke is this many logical units long. */
    minLength: 28,
    /** Re-measure each time the stroke grows by this many logical units. */
    step: 6,
    /** Points the stroke so far and each sigil's opening stretch are resampled to. */
    samples: 32,
    /** How much bigger or smaller than the guide a sigil may be drawn and still be recognised. */
    band: 1.6,
    /** A sigil drops when its prefix error is above this... */
    dropAbove: 0.4,
    /** ...and this much worse than the best sigil's. */
    margin: 0.25,
    /** A finger that stays within this many logical units of where it went down is holding still... */
    stillRadius: 10,
    /** ...and after this many seconds of holding still, the school marks float up as a reminder. */
    remindAfter: 0.35,
    /** Lifting partway through a piece casts the spell finished at the last join, at this share of its power. */
    unfinishedPower: 0.8,
    /** The stroke counts as having gone on past a finished spell once it is this much longer than that spell's part of it. */
    goneOnBy: 1.08,
  },
  /** Coaching while a sigil is learned (see Coach.ts). */
  coach: {
    /** A trace quicker than this share of par that lost its shape was rushed. */
    rushedBelow: 0.8,
    /** A press that moves less than this many logical units before lifting is a tap (it shows the next spell). */
    tapBelow: 12,
    /** How many of the stroke's newest samples (out of select.samples) its live drift is judged on. */
    driftSamples: 6,
    /** Live drift (normalized distance) at which the stroke turns from gold to orange, and from orange to red. */
    driftNear: 0.12,
    driftOff: 0.25,
    /** How far along the shared path (0 to 1) counts as having reached its end, where the next choice is. */
    forkAt: 0.9,
    /** A join counts as passed this little short of it, since a fit's reach can stop just shy of the end. */
    joinSlack: 0.01,
    /** The walkthrough: a wait before the pace dot sets off, a pause at each join, and a hold at the end, in seconds. */
    demoLead: 0.5,
    demoPause: 0.45,
    demoTail: 1.2,
  },
  /**
   * Mastery stages, per glyph: Learning, then Practised after `practisedAt` clean casts of it, then
   * Memorised after `memorisedAt`. A piece is clean when its precision is at least `cleanPiece`.
   */
  mastery: {
    practisedAt: 5,
    memorisedAt: 10,
    cleanPiece: 0.6,
    /** How far from the guide's line (logical units, about 0.17 mm each) still counts as perfect: the lane, at each stage. */
    lane: { learning: 18, practised: 12, memorised: 9 },
    /** While learning, a recognised spell always casts: at this share of its power at 0 precision, up to full. */
    learningPower: 0.3,
    /** While learning, the guide's light waits this many logical units ahead of the finger. */
    leadUnits: 60,
  },
  /** The lessons (see Lessons.ts). */
  lessons: {
    /** Good tries that pass a lesson. */
    passAfter: 3,
    /** An aim counts as dragged once the finger has moved this many logical units from where it went down. */
    dragAtLeast: 40,
    /** A tap this close to a piece of the walkthrough (logical units) drills that piece. */
    pieceReach: 24,
  },
  /** Aiming a projectile from your mage (see Practice.ts). */
  aim: {
    /** Lifting within this many logical units of your mage lets the spell go instead of firing it. */
    letGo: 36,
  },
  /** Reading the shape step's stroke as a line or a circle (see Shape.ts). */
  shape: {
    /** Strokes shorter than this many logical units are taps. */
    minLength: 36,
    /** A line's ends are at least this fraction of its drawn length apart. */
    lineStraightness: 0.86,
    /** A circle goes at least this far round its centre (in turns)... */
    circleMinTurns: 0.75,
    /** ...and no more than this. */
    circleMaxTurns: 1.6,
    /** How far a circle's radius may wander, as a fraction of its mean radius (standard deviation). */
    circleWobble: 0.3,
  },
};

export type Tuning = typeof TUNING;
