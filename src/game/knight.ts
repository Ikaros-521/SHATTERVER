import { ARENA_W } from './config';
import { ANY_PART } from './bossShots';
import { KNIGHT_DISCS } from '../render/boss/knight/layout';
import { bossDurabilityAt } from './character';
import type { CharacterDef, CharacterPart, DiscAt } from './character';

/**
 * 白银骑士·诺瓦 as the fight sees her: the campaign's fifth character boss, on the twenty-fifth
 * level — the deepest a run goes. Where 薇斯珀 throws from lamps and 灼华 from lanterns, she is
 * discipline itself: aimed volleys off her sword, and the ladder's last rung, the stream — a
 * chain of shots that re-aims each wave — is hers to introduce. Her nine pictures are her nine
 * drawings, worn through in the order they were drawn: she weakens through them one to nine.
 *
 * Her durability comes from the loop's own curve (`bossDurabilityAt`): one more step than 绯樱
 * at the twentieth, the same growth every boss after her will stand on.
 */

/** Her steel: a long cold edge, hers alone among the casts' warm shots. */
const BLADE = { radius: 8, visual: 'blade', tint: 0xcfe0ff } as const;
/** The heavy hammer she lobs from her shield arm: hung a beat, then falling fast. */
const HAMMER = { ...BLADE, radius: 10, speed: 110, accel: 720, top: 520, hold: 0.55 } as const;

/**
 * The regions of her a ball can strike, with how tough each is and how much of her it is.
 *
 * The same broad parts as 薇斯珀's cut — head, body, skirt, and what hangs at either side (her
 * sword, her cloak) — laid over her by `tools/boss-cut/stages.py`. A part wears by the blow, not
 * by the damage (`characterBoss.ts`), so `hp` is blows; her weight follows her durability, so the
 * gauge moves evenly however the player aims. Her skirt is the broad band behind everything; her
 * sides are small and cost a few blows each.
 */
/**
 * The protocols strike her too — the laser's lane, the lance, the thunderhead, the blasts and the
 * shards her keep leaves behind (`combat.ts`) — so she asks for more blows than the ball-only
 * curve she stands on. One number for her, set against the gates in `boss-balance.test.ts`.
 * 2026-11-30, raised by two fifths for the knockback cap (`characterBoss.ts`): her parts no
 * longer drift off the field under fire, so the whole fight lands where it is aimed and the bot
 * was through her two fifths too soon; this is the pacing the fight was tuned at, by measurement.
 */
export const PROTOCOL_BLOWS = 2.27;

const TOTAL = Math.round(bossDurabilityAt(25) * PROTOCOL_BLOWS);

const REGION: Record<string, { defense: number; hp: number; weight: number; order: number }> = {
  // Her head under its lowered visor: small, high, and the mark of a good aim.
  head: { defense: 0.1, hp: Math.round(TOTAL * 0.1375), weight: 0.1375, order: 3 },
  // Her armoured body: where the ball lands once the skirt has gone.
  body: { defense: 0.2, hp: Math.round(TOTAL * 0.225), weight: 0.225, order: 2 },
  // Her skirt: the broadest target, behind everything — most of the fight.
  skirt: { defense: 0.3, hp: Math.round(TOTAL * 0.525), weight: 0.525, order: 0 },
  // Her sword arm and her cloak side: small, and a few blows each.
  'side.L': { defense: 0.25, hp: Math.round(TOTAL * 0.05), weight: 0.05, order: 1 },
  'side.R': { defense: 0.25, hp: Math.round(TOTAL * 0.0625), weight: 0.0625, order: 1 },
};

/** Every hitbox the cut laid over her, gathered by the region it belongs to. */
function partsOf(): CharacterPart[] {
  const byRegion = new Map<string, DiscAt[]>();
  for (const [region, fx, fy, radius, live] of KNIGHT_DISCS) {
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

export const KNIGHT: CharacterDef = {
  id: 'knight',
  name: '白银骑士·诺瓦',
  parts: partsOf(),
  // No shield and no core she is guarding: she is worn all over, one region at a time.
  core: null,
  shield: null,
  // Nine pictures, each giving way at a tenth of her: she wears through them one to nine, the
  // last standing while nothing of her is. Her phases were tuned to the five-picture ladder —
  // 0.6, 0.4 and 0.24 all sit on its tenth marks too, so her fight keeps its old pacing and
  // only her face changes beneath it.
  stages: { until: [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2] },
  // Her phases fall where her pictures change — 0.6 and 0.4 are picture changes, and her last
  // opens at 0.24, a shade before the darkest picture, so her last stand plays while she is
  // still on her feet.
  phases: [0.6, 0.4, 0.24],
  // Figure units are measured off the pictures by her chest sigil, 8.8 picture pixels to the
  // unit (`stages.py` was given the sigil as her mark and a fixed scale, one `upp` for all
  // nine). She hangs by that sigil: about 390 world units tall, her helmet's crest clear of
  // the HUD and her boots fading out above the field.
  figure: 1.75,
  x: ARENA_W / 2,
  y: 258,
  swayX: 24,
  swayRate: 0.85,
  bobY: 5,
  bobRate: 1.25,
  tilt: 0.012,
  // The deepest wall hits with the deepest tempo: a beat sooner in every phase than her peers,
  // so her rotations come round often enough to feel like a siege, not a skirmish.
  attackCd: [2.2, 1.9, 1.6, 1.3],
  attacks: [
    // Everything of hers is steel: aimed volleys off her sword, a hammer hung and dropped from
    // her shield arm, blades shaken from her helmet's brim. The volleys come off her sword side
    // while it stands; a volley with an any-part fallback fires from every part she has left.
    { kind: 'volley', from: ['side.L'], shots: 2, shot: BLADE },
    // Her signature: the stream, the ladder's last rung (`PATTERN_LEVELS` keeps it for the
    // twenty-fifth) — a hose of one blade a wave, every wave aimed afresh at the paddle.
    { kind: 'stream', from: ['body', ANY_PART], shot: BLADE },
    { kind: 'rain', from: ['head'], shots: 6, shot: BLADE },
    { kind: 'orb', from: ['side.R', 'body'], shot: HAMMER },
    { kind: 'volley', from: ['side.L'], shots: 2, shot: BLADE },
    // The closing fan and the cross of blades that curls back: fifteenth-level stuff, hers by
    // the ladder the moment she stands.
    { kind: 'fan', from: ['head', ANY_PART], shots: 4, spread: 0.2, shot: BLADE },
    { kind: 'arc', from: ['skirt', ANY_PART], shot: BLADE },
    // From her second phase the hose lengthens: seven aimed blades in the one chain.
    { kind: 'stream', from: ['body', ANY_PART], waves: 7, phase: 2, shot: BLADE },
    // Her third: the three-armed spiral of blades, told of by a gathering of light; and her
    // judgment — the two lanes of cold light told of where they will fall, striking where the
    // paddle stood. The leaving is the defence, and hers is the one cast that teaches it: this
    // is the move that is hers alone, thrown on a short breath so it reads as a rhythm of her
    // own and not a rare event.
    { kind: 'spiral', from: ['body', ANY_PART], phase: 3, windup: 0.45, shot: BLADE },
    { kind: 'laser', from: ['body', ANY_PART], phase: 3, shots: 2, cd: 3.5, windup: 0.7 },
    // Her last stand opens with the sentence, not the storm: three lanes at once, told of
    // together, struck one after another — and never again. Then the nine-blade chain follows
    // on a short breath, and the fight is all storm from there.
    { kind: 'laser', from: ['body', ANY_PART], phase: 4, once: true, shots: 3, windup: 0.8, cd: 2 },
    // Her last stand, thrown the moment the fourth phase opens and never again: nine aimed
    // blades, one chain, re-aimed with every one of them.
    { kind: 'stream', from: ['body', ANY_PART], waves: 9, phase: 4, once: true, shot: BLADE },
  ],
  color: 0xcfe0ff,
  reforge: { every: 12, late: 8, row: 18, count: 4 },
};
