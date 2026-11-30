import { ARENA_W } from './config';
import { ANY_PART } from './bossShots';
import { IKAROS_DISCS } from '../render/boss/ikaros/layout';
import { bossDurabilityAt } from './character';
import type { CharacterDef, CharacterPart, DiscAt } from './character';

/**
 * 空之女王·伊卡洛斯 as the fight sees her: the campaign's seventh character boss, on the
 * thirty-fifth level. She is the first of three who were never of the shattered world at all —
 * the sky cracked and she fell through it, into the starfall field — and her fight is what fell
 * with her: the oldest and heaviest of the winged arsenals. Everything the garden threw, she
 * throws harder and a beat slower; what is hers alone is that her shots do not give up (Artemis
 * turns after the paddle for a breath) and that her last stand is the mobile fortress the
 * pictures show her wings becoming.
 *
 * Her five pictures are her wings wearing out — folded, spread, at their fullest under her
 * battle halo, one of them broken, and furled at the last with the first smile on her face and
 * a watermelon in her arms: no wound anywhere in them, only the comic grammar of the comic she
 * is from, which is what the platform's imagery rules ask of her.
 *
 * Her durability comes from the loop's own curve (`bossDurabilityAt`): one more step than 苏棠
 * at the thirtieth, the same growth every boss after her will stand on.
 */

/** Her pink feather: wing-light thrown as a soft dart that flutters a little on its course. */
const FEATHER = { radius: 7, visual: 'feather', tint: 0xff9ad5 } as const;
/**
 * Artemis: a feather that turns after the paddle for a breath before it flies straight — the
 * permanent pursuit of hers, cut down to what a paddle that stands still still meets.
 */
const ARTEMIS = { ...FEATHER, radius: 8, seek: 1.4, turn: 1.8 } as const;
/**
 * Apollon's heavy core: thrown slow, hung a beat, then dropping fast — and bursting into its
 * scatter of feathers mid-air, as her great bow looses a sheaf and not one shaft.
 */
const APOLLON = { ...FEATHER, radius: 10, speed: 110, accel: 720, top: 520, hold: 0.55 } as const;

/**
 * The regions of her a ball can strike, with how tough each is and how much of her it is.
 *
 * The same broad parts as 苏棠's cut — head, body, and the skirt band behind everything — laid
 * over her by `tools/boss-cut/stages.py`. A part wears by the blow, not by the damage
 * (`characterBoss.ts`), so `hp` is blows; her weight follows her durability, so the gauge moves
 * evenly however the player aims. Where the cut lays discs at either side of her (her wings,
 * where a picture spreads them) they wear the skirt down as one: a side drawn by some pictures
 * only would be a region the balls could never finish alone.
 */
/**
 * The protocols strike her too — the laser's lane, the lance, the thunderhead, the blasts and
 * the shards a fight leaves behind (`combat.ts`) — so she asks for more blows than the ball-only
 * curve she stands on. The mark-up sits under the garden's, though: her barrage is the denser
 * (the Artemis pursuit, the lanes, the spiral), and a paddle that spends its time under it lands
 * fewer blows a second. Rebased with the cast when the knockback cap landed
 * (`characterBoss.ts`, 2026-11-30): her parts no longer walk off the field under fire, and at
 * her first cut the bots' median win fell to sixty-nine seconds. One number for her, set
 * against the gates in `boss-balance.test.ts`.
 */
export const PROTOCOL_BLOWS = 3;

const TOTAL = Math.round(bossDurabilityAt(35) * PROTOCOL_BLOWS);

const REGION: Record<string, { defense: number; hp: number; weight: number; order: number }> = {
  // Her head under its ahoge: small, high, and the mark of a good aim.
  head: { defense: 0.1, hp: Math.round(TOTAL * 0.145), weight: 0.145, order: 3 },
  // Her body: where the ball lands once the skirt has gone.
  body: { defense: 0.2, hp: Math.round(TOTAL * 0.17), weight: 0.17, order: 2 },
  // The broad band behind everything — her dress, and her wings where a picture spreads them.
  skirt: { defense: 0.3, hp: Math.round(TOTAL * 0.685), weight: 0.685, order: 0 },
};

/** Every hitbox the cut laid over her, gathered by the region it belongs to. */
function partsOf(): CharacterPart[] {
  const byRegion = new Map<string, DiscAt[]>();
  for (const [cut, fx, fy, radius, live] of IKAROS_DISCS) {
    // The cut's side zones are her wings, and hang beside the dress: they wear it down as one.
    const region = cut === 'side.L' || cut === 'side.R' ? 'skirt' : cut;
    const list = byRegion.get(region) ?? [];
    // Solid where a picture draws it and nowhere else: the cut says which pictures those are.
    list.push({ fx, fy, radius, live });
    byRegion.set(region, list);
  }
  return Object.entries(REGION).map(([id, tune]) => ({
    id,
    discs: byRegion.get(id) ?? [],
    ...tune,
  }));
}

export const IKAROS: CharacterDef = {
  id: 'ikaros',
  name: '空之女王·伊卡洛斯',
  parts: partsOf(),
  // No shield and no core she is guarding: she is one drawing, worn all over.
  core: null,
  shield: null,
  // Five pictures, each giving way at a fifth of her: folded, spread, at their fullest under
  // her halo, one wing broken, and furled — the last standing while nothing of her is.
  stages: { until: [0.8, 0.6, 0.4, 0.2] },
  // Her phases fall where her pictures change — 0.6 and 0.4 are picture changes, and her last
  // opens at 0.22, a shade before her darkest picture, so her last stand plays while she is
  // still on her feet.
  phases: [0.6, 0.4, 0.22],
  // Figure units are measured off the pictures by her eyes, 20 apart (`stages.py`). Like 苏棠
  // she is a full-length drawing, and hangs where she does: her crown clear of the HUD and her
  // hem fading out above the field.
  figure: 2.2,
  x: ARENA_W / 2,
  y: 222,
  swayX: 24,
  swayRate: 0.8,
  bobY: 5,
  bobRate: 1.15,
  tilt: 0.01,
  // The heaviest arsenal of the cast is also the slowest: a beat behind the garden in every
  // phase, so that what she throws has room to be read — and dodged — before the next of it.
  attackCd: [2.8, 2.4, 2.0, 1.7],
  attacks: [
    // Her introductions: an aimed pair off her brow, feathers shaken loose across her wings,
    // and the heavy core that hangs a beat before it drops and bursts into feathers mid-air.
    { kind: 'volley', from: ['head'], shots: 2, shot: FEATHER },
    { kind: 'rain', from: ['body'], shots: 6, shot: FEATHER },
    { kind: 'orb', from: ['skirt', 'body'], scatter: 5, shot: APOLLON },
    // Artemis, from her second phase: the homing fan — four feathers that turn after the
    // paddle for a breath. They close on whoever stands still, and are met by standing still.
    { kind: 'fan', from: ['head', ANY_PART], phase: 2, shots: 4, spread: 0.2, shot: ARTEMIS },
    { kind: 'volley', from: ['head'], shots: 2, shot: FEATHER },
    // The crescent her wings throw: a fan that curls back on its course into a cross —
    // fifteenth-level stuff, hers by the ladder the moment she stands.
    { kind: 'arc', from: ['skirt', ANY_PART], shot: FEATHER },
    // The Artemis curtain: a column at a time across the whole width, with two beats of rest.
    { kind: 'sweep', from: ['body', ANY_PART], phase: 2, gaps: 2, shot: FEATHER },
    // Her third: the Aegis pulse — a ring, eight feathers laid all round her, of which what
    // Her third opens with the Aegis pulse — one ring, eight feathers laid all round her, of
    // which what comes down lands under her — thrown the moment the phase comes and never
    // again: a ring in every round was a fight the paddle never got a blow in edgewise (its
    // median ran four minutes in the bots' hands; once, under two). After it, her third is the
    // lanes of light where Apollon's great arrows will fall — the move that is met by leaving —
    // and the three-armed spiral.
    { kind: 'ring', from: ['body', ANY_PART], phase: 3, once: true, cd: 1.5, shot: FEATHER },
    { kind: 'laser', from: ['body', ANY_PART], phase: 3, shots: 2, cd: 3.5, windup: 0.7 },
    { kind: 'spiral', from: ['body', ANY_PART], phase: 3, windup: 0.45, shot: FEATHER },
    // Her last stand opens with the Uranus System: three rings in a row, one pulse after
    // another, and never again. Then the Artemis hose follows on a short breath — a chain of
    // feathers, re-aimed with every one of them — and the fight is all storm from there.
    {
      kind: 'ring',
      from: ['body', ANY_PART],
      phase: 4,
      once: true,
      waves: 3,
      every: 0.55,
      cd: 2.5,
      shot: FEATHER,
    },
    { kind: 'stream', from: ['body', ANY_PART], phase: 4, waves: 7, shot: ARTEMIS },
  ],
  color: 0xff9ad5,
  reforge: { every: 12, late: 8, row: 18, count: 4 },
};
