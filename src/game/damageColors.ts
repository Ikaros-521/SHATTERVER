import type { DamageSource } from './combat';

/**
 * The damage vocabulary in colour.
 *
 * Every number on the field, every shield pip flash and every line of the run's hit log draws its
 * hue from here, so one cause always wears one colour wherever it is named — the popup above a
 * brick, the `-1` above the paddle, the run report on the results screen and the pause legend.
 * The renderer and the UI both read these; the words live in the dictionaries (`log.*`).
 */

/** Damage the build deals out, by the `DamageSource` categories (`combat.ts`). */
export const DEALT_COLORS: Record<DamageSource, number> = {
  ball: 0xffffff, // direct ball hits stay white (crits gold, executes violet, as always)
  secondary: 0x2fd6a8, // procs — explosions, lightning, lasers, shards, echoes, companions
  dot: 0x8dff5a, // ticks — corrosion green; burn-only ticks keep their ember (fx.ts)
  area: 0x8f7dff, // lingering zones — holes, fire pools, the singularity
};

/** Damage the paddle takes, by the `HitKind` of the log (`damageLog.ts`). */
export const HIT_COLORS: Record<string, number> = {
  bullet: 0xff2fb0, // a shot past the paddle — the danmaku's own magenta
  beam: 0x9be8ff, // a told-of beam striking its lane — the ice cyan
  strike: 0xffe14d, // a song / plunge beat — the lightning yellow
  breach: 0xff3d5a, // a brick past the danger line — the warning red
  debug: 0x9fb0cf, // the test hook (`__shatterverse.lose`)
};

/** The colour a shield loss is drawn in, everywhere it is drawn. */
export function hitColor(kind: string): number {
  return HIT_COLORS[kind] ?? HIT_COLORS.debug!;
}
