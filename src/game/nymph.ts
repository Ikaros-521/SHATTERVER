import { ARENA_W } from './config';
import { ANY_PART } from './bossShots';
import { NYMPH_DISCS } from '../render/boss/nymph/layout';
import { bossDurabilityAt } from './character';
import type { CharacterDef, CharacterPart, DiscAt } from './character';

/**
 * 电子之翼·妮姆芙 as the fight sees her: the campaign's eighth character boss, on the fortieth
 * level — the second of the three who fell into the shattered world, and the one who came
 * looking for the first. She is electronic warfare and nothing else: where 伊卡洛斯 pursues, she
 * interferes. Nothing of hers flies straight — every shot of hers is a chip of signal weaving on
 * its course — and what she does to the field is what she does to anything: lanes of jamming
 * light where the paddle stood, drone terminals hung overhead and dashed down one after another,
 * and the song she cannot help (Paradise Song): one slow wave of sound that sweeps the whole
 * width, column after column from the left, with no rest in it — met by travelling with it.
 *
 * Her five pictures are her story in the order it was told: arms crossed, calling the one below
 * her a bug; the intrusion; the song; her wings torn out — and grown back. She is the one cast
 * who loses something whole and gets it again; no wound is anywhere in her pictures, only a
 * pair of wings gone from one and back in the next.
 *
 * Her durability comes from the loop's own curve (`bossDurabilityAt`): one more step than
 * 伊卡洛斯 at the thirty-fifth, the same growth every boss after her will stand on.
 */

/** Her bit: a chip of blue signal that weaves on its course — nothing of hers flies straight. */
const BIT = { radius: 7, visual: 'bit', tint: 0x7ec8ff, sway: 10, swayRate: 5 } as const;
/** A packet: thrown slow, hung a beat, then dropping fast — bursting into its bits mid-air. */
const PACKET = { ...BIT, radius: 10, speed: 110, accel: 720, top: 520, hold: 0.55 } as const;
/** A drone terminal: thrown slow to where it was aimed, hanging there a beat, then dashing down. */
const DRONE = { ...BIT, radius: 8, speed: 110, accel: 800, top: 540, hold: 0.6 } as const;

/**
 * The regions of her a ball can strike, with how tough each is and how much of her it is.
 *
 * The same broad parts as the cast's cuts — head, body, and the skirt band behind everything —
 * laid over her by `tools/boss-cut/stages.py`. A part wears by the blow, not by the damage
 * (`characterBoss.ts`), so `hp` is blows; her weight follows her durability, so the gauge moves
 * evenly however the player aims. Where the cut lays discs at either side of her (her wings,
 * where a picture draws them) they wear the skirt down as one: a side drawn by some pictures
 * only would be a region the balls could never finish alone — and hers are absent from one
 * picture whole.
 */
/**
 * The protocols strike her too — the laser's lane, the lance, the thunderhead, the blasts and
 * the shards a fight leaves behind (`combat.ts`) — so she asks for more blows than the ball-only
 * curve she stands on. Marked up as the cast is since the knockback cap (`characterBoss.ts`,
 * 2026-11-30): her parts no longer walk off the field under fire. One number for her, set
 * against the gates in `boss-balance.test.ts`.
 */
export const PROTOCOL_BLOWS = 3;

const TOTAL = Math.round(bossDurabilityAt(40) * PROTOCOL_BLOWS);

const REGION: Record<string, { defense: number; hp: number; weight: number; order: number }> = {
  // Her head under its headband: small, high, and the mark of a good aim.
  head: { defense: 0.1, hp: Math.round(TOTAL * 0.145), weight: 0.145, order: 3 },
  // Her body: where the ball lands once the skirt has gone.
  body: { defense: 0.2, hp: Math.round(TOTAL * 0.17), weight: 0.17, order: 2 },
  // The broad band behind everything — her dress, and her wings where a picture draws them.
  skirt: { defense: 0.3, hp: Math.round(TOTAL * 0.685), weight: 0.685, order: 0 },
};

/** Every hitbox the cut laid over her, gathered by the region it belongs to. */
function partsOf(): CharacterPart[] {
  const byRegion = new Map<string, DiscAt[]>();
  for (const [cut, fx, fy, radius, live] of NYMPH_DISCS) {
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

export const NYMPH: CharacterDef = {
  id: 'nymph',
  name: '电子之翼·妮姆芙',
  parts: partsOf(),
  // No shield and no core she is guarding: she is one drawing, worn all over.
  core: null,
  shield: null,
  // Five pictures, each giving way at a fifth of her: arms crossed, the intrusion, the song,
  // her wings gone, her wings grown back — the last standing while nothing of her is.
  stages: { until: [0.8, 0.6, 0.4, 0.2] },
  // Her phases fall where her pictures change — 0.6 and 0.4 are picture changes, and her last
  // opens at 0.22, a shade before her last picture: her last stand plays while she is still on
  // her feet, and the wings come back into the fight under it.
  phases: [0.6, 0.4, 0.22],
  // Figure units are measured off the pictures by her eyes, 20 apart (`stages.py`). She is
  // drawn the smallest of the cast and hangs where the garden does, her crown clear of the HUD
  // and her hem fading out above the field.
  figure: 2.2,
  x: ARENA_W / 2,
  y: 222,
  swayX: 20,
  swayRate: 0.9,
  bobY: 5,
  bobRate: 1.2,
  tilt: 0.01,
  // An interference fighter keeps up a steady nagging rather than a siege: a shade quicker than
  // the sky queen in every phase, and never the heaviest barrage on the field.
  attackCd: [2.5, 2.2, 1.9, 1.7],
  attacks: [
    // Her opening: an aimed pair off her brow, a rain of bits across her wings, and the packet
    // that hangs a beat before it drops and bursts into its bits mid-air.
    { kind: 'volley', from: ['head'], shots: 2, shot: BIT },
    { kind: 'rain', from: ['body'], shots: 6, shot: BIT },
    { kind: 'orb', from: ['skirt', 'body'], scatter: 6, shot: PACKET },
    // From her second phase: Aphrodite, her particle jamming — two lanes of light told of where
    // the paddle stands, struck where it stood; the leaving is the defence. And her drone
    // terminals, thrown slow to where they were aimed, hanging a breath, then dashing down one
    // after another — met, as any fan is, by standing under the aim.
    { kind: 'laser', from: ['body', ANY_PART], phase: 2, shots: 2, cd: 4.5, windup: 0.7 },
    { kind: 'lanterns', from: ['skirt', ANY_PART], phase: 2, shots: 4, shot: DRONE },
    { kind: 'volley', from: ['head'], shots: 2, shot: BIT },
    // The closing weave: a fan thrown wide that curls back on its course into a cross —
    // fifteenth-level stuff, hers by the ladder the moment she stands.
    { kind: 'arc', from: ['skirt', ANY_PART], shot: BIT },
    // Her third is the Paradise Song: one slow wave of sound that sweeps the whole width, column
    // after column from the left, with no rest in it — she sings and cannot help it. The wave
    // front is the tell, and the paddle that travels with it meets every note; then it comes
    // round again, a breath longer than anything else she throws.
    {
      kind: 'sweep',
      from: ['body', ANY_PART],
      phase: 3,
      gaps: 0,
      every: 0.34,
      windup: 0.5,
      cd: 3,
      shot: BIT,
    },
    // Her drones come two waves at a time from her third, the second from wherever she stands,
    // and she waits a breath after them: at the garden's pace this round of hers was the one the
    // bots fell to most (five of thirteen), and the breath after the drones hands most of them
    // back (eleven of thirteen).
    { kind: 'lanterns', from: ['skirt', ANY_PART], phase: 3, shots: 6, waves: 2, cd: 2.5, shot: DRONE },
    { kind: 'spiral', from: ['body', ANY_PART], phase: 3, windup: 0.45, shot: BIT },
    // Her last stand opens with the full intrusion: six marks lit low over the field at once,
    // each bursting where it stood, one after another — and never again.
    { kind: 'bloom', from: ['body', ANY_PART], phase: 4, once: true, shots: 6, shot: BIT },
  ],
  color: 0x7ec8ff,
  // Her hold over the brick field: her force-field program, laying a row of armoured bricks
  // where the wall had come down.
  reforge: { every: 12, late: 8, row: 18, count: 4 },
};
