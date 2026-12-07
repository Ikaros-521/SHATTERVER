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
 * its course — and what she does to the field is what she does to anything. Her interference
 * works on the player's own shots, not only against them: a dome of jamming told of over her own
 * body, a circle that holds her whole figure, inside which every ball's course is rewritten while
 * it lasts (spun, and dragged down); and from her last stand on, the balls themselves — a few
 * marked where they fly,
 * glitching a breath, then falling again as shots of hers, each one dangling the ball it was
 * back within the paddle's reach, for the blocking of it takes the ball straight home. Her lanes
 * of light stand where the paddle stood, her drone terminals hang overhead and dash down one
 * after another; and the song she cannot help (Paradise Song) is a lane of light poured from
 * her mouth to the ground where the paddle stood, striking on the beat until it is spent —
 * met by holding the light, as any attack is held.
 *
 * Her six pictures are her story in the order it was told: arms crossed, calling the one below
 * her a bug; the intrusion; the song; her wings torn out; one grown back; both back, with a
 * caramel apple in her hands and the first smile on her face. She is the one cast who loses
 * something whole and gets it again; no wound is anywhere in her pictures, only a pair of wings
 * gone from one and back in the next.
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
 * Three broad parts laid over her by `tools/boss-cut/stages.py`: her head, her body to the hem
 * of her dress, and what stands below it — her legs, where the ball arrives first. A part wears
 * by the blow, not by the damage (`characterBoss.ts`), so `hp` is blows; her weight follows her
 * durability, so the gauge moves evenly however the player aims. She is a slim cast, and was cut
 * with a disc half the gown's size (`--radius 13 --head 0.2`): at the gown's disc nothing fit a
 * limb, and two discs were left to carry her legs. Where the cut lays discs at either side of
 * her — the tips of her wings, of her holograms, of her song — they wear the legs down as one:
 * a side drawn by some pictures only would be a region the balls could never finish alone, and
 * hers are absent from two pictures whole.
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
  // Her head under its headband, twin-tails and all: the mark of a good aim, and never the
  // first thing the ball finds.
  head: { defense: 0.1, hp: Math.round(TOTAL * 0.15), weight: 0.15, order: 3 },
  // Her body and dress — and her wings where a picture spreads them, within reach of her middle.
  body: { defense: 0.2, hp: Math.round(TOTAL * 0.45), weight: 0.45, order: 2 },
  // Her legs, the front line the ball comes up against, and the far tips of her wings and
  // holograms behind everything.
  skirt: { defense: 0.3, hp: Math.round(TOTAL * 0.4), weight: 0.4, order: 0 },
};

/** Every hitbox the cut laid over her, gathered by the region it belongs to. */
function partsOf(): CharacterPart[] {
  const byRegion = new Map<string, DiscAt[]>();
  for (const [cut, fx, fy, radius, live] of NYMPH_DISCS) {
    // The cut's side zones are the tips of her wings and holograms: they wear the legs down as one.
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
  // Six pictures, each giving way at a sixth of her: arms crossed, the intrusion, the song, her
  // wings gone, one back, both back — the last standing while nothing of her is.
  stages: { until: [0.84, 0.68, 0.52, 0.36, 0.2] },
  // Her phases fall where her pictures change: she gets serious as the song begins (0.68), her
  // third opens on the wings gone (0.52), and her last on the one grown back (0.36) — each
  // phase's line said over the picture it is about.
  phases: [0.68, 0.52, 0.36],
  // Figure units are measured off the pictures by her eyes, 20 apart (`stages.py`). She is
  // drawn the smallest of the cast, and seven heads tall where the garden is five: at the
  // garden's scale her boots would reach the danger line. So she hangs at four fifths of it —
  // her crown clear of the HUD, her boots fading out above the field, and her holograms inside
  // the walls.
  figure: 1.8,
  x: ARENA_W / 2,
  y: 226,
  swayX: 20,
  swayRate: 0.9,
  bobY: 5,
  bobRate: 1.2,
  tilt: 0.01,
  // Her lips sit fourteen figure units under the eye anchor: where the Paradise Song leaves her.
  mouthDrop: 14,
  // An interference fighter keeps up a steady nagging rather than a siege: a shade quicker than
  // the sky queen in every phase, and never the heaviest barrage on the field.
  attackCd: [2.5, 2.2, 1.9, 1.7],
  attacks: [
    // Her opening: an aimed pair off her brow, a rain of bits across her wings, and the packet
    // that hangs a beat before it drops and bursts into its bits mid-air.
    { kind: 'volley', from: ['head'], shots: 2, shot: BIT },
    { kind: 'rain', from: ['body'], shots: 6, shot: BIT },
    { kind: 'orb', from: ['skirt', 'body'], scatter: 6, shot: PACKET },
    // From her second phase the interference begins in earnest: the jamming pillar, her particle curtain —
    // two lanes of light told of where the paddle stands, struck where it stood; the leaving is
    // the defence. Beside it, the jamming dome proper — told of over her own body, a circle that
    // holds her whole figure, standing a while, and every ball that flies through it coming out
    // with a rewritten course: spun, and dragged down towards the floor. The way around it is the
    // player's to find — along the walls, or before it stands. And
    // her drone terminals, thrown slow to where they were aimed, hanging a breath, then dashing
    // down one after another — met, as any fan is, by standing under the aim.
    { kind: 'laser', from: ['body', ANY_PART], phase: 2, shots: 2, cd: 4.5, windup: 0.7 },
    { kind: 'jam', from: ['body', ANY_PART], phase: 2, cd: 5, windup: 0.7, dur: 3.6 },
    { kind: 'lanterns', from: ['skirt', ANY_PART], phase: 2, shots: 4, shot: DRONE },
    { kind: 'volley', from: ['head'], shots: 2, shot: BIT },
    // The closing weave: a fan thrown wide that curls back on its course into a cross —
    // fifteenth-level stuff, hers by the ladder the moment she stands.
    { kind: 'arc', from: ['skirt', ANY_PART], shot: BIT },
    // Her third is the Paradise Song: light poured from her mouth to a patch of the paddle's
    // ground, standing there and striking it on the beat until it is spent. Its beats are met
    // like any attack — the paddle holding the light blocks them, the paddle away pays them —
    // while the light itself swallows every ball that flies into it. She sings and cannot help it.
    { kind: 'song', from: ['head', ANY_PART], phase: 3, windup: 0.9, cd: 4.5, cry: 'skillSong' },
    // Her drones come two waves at a time from her third, the second from wherever she stands,
    // and she waits a breath after them: at the garden's pace this round of hers was the one the
    // bots fell to most (five of thirteen), and the breath after the drones hands most of them
    // back (eleven of thirteen).
    { kind: 'lanterns', from: ['skirt', ANY_PART], phase: 3, shots: 6, waves: 2, cd: 2.5, shot: DRONE },
    { kind: 'spiral', from: ['body', ANY_PART], phase: 3, windup: 0.45, shot: BIT },
    // Her last stand opens with the full intrusion: six marks lit low over the field at once,
    // each bursting where it stood, one after another — and never again. After it, the theft:
    // balls marked where they fly, glitching a breath, then falling again as shots of hers —
    // each one catchable, and the catching of it hands the ball straight back.
    { kind: 'bloom', from: ['body', ANY_PART], phase: 4, once: true, shots: 6, shot: BIT },
    { kind: 'steal', from: ['body', ANY_PART], phase: 4, steals: 2, windup: 0.8, cd: 4.5 },
  ],
  color: 0x7ec8ff,
  // Her hold over the brick field: her force-field program, laying a row of armoured bricks
  // where the wall had come down.
  reforge: { every: 12, late: 8, row: 18, count: 4 },
};
