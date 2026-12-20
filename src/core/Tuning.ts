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
};

export type Tuning = typeof TUNING;
