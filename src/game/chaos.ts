import { ARENA_W } from './config';
import { ANY_PART } from './bossShots';
import { CHAOS_DISCS } from '../render/boss/chaos/layout';
import { bossDurabilityAt } from './character';
import type { CharacterDef, CharacterPart, DiscAt } from './character';

/**
 * 漆黑之翼·卡奥斯 as the fight sees her: the campaign's tenth character boss, on the fiftieth
 * level — the last and the least of the sky's children, the one who came up from under it. The
 * three who fell through the crack came down; she floated up out of the black the crack opened
 * over, a child of the deep water with steel for wings and nothing learned of holding back.
 *
 * Everything of hers is one system — the self-evolving program (Pandora): every break of her is a
 * change she comes back from other. Her phases are cut exactly on her pictures, so that each time
 * she wears through one she evolves on the spot, and what she kept for the phase she has come to
 * is the first thing she throws in it. All through the fight, twice round and more once her third
 * phase has come, are her wings themselves: a lane told of where the paddle stood and struck once,
 * an edge out of each end of them running in to the point — the one attack she makes with her
 * wings rather than throws from them (`lance`). What she is between those: the counter-perception
 * system (Medusa) — a volley from every region of her at once, shots from three places a figure
 * apart, as if there were suddenly more of her than one; the super-high-frequency vibration core
 * (Chimera) — fire, thrown as a hanging ball that bursts into burning embers over the open field;
 * the steel of her wings, thrown as edges that weave on their course; and from her third phase the
 * great fireball — her wings folding in on one shot a little wider than a paddle across, let go to come
 * down the field and go off where it lands, held or not (`inferno`). She mends as she goes — the
 * deep water's pieces float back up into the wall where it had come down (her reforge) — and her
 * last stand opens with the one she grew into: three pulses of the whole of her wings, one after
 * another and never again, and then a chain of edges, each aimed anew as it leaves her.
 *
 * Her six pictures are her story in the order it was told: the nun adrift, the stance, the
 * over-fed shattering, the wings grown back cream, the kneel with her arms open. No wound is
 * anywhere in them; what changes is her wings and her posture.
 *
 * Her durability comes from the loop's own curve (`bossDurabilityAt`): one more step than
 * 阿斯特蕾亚 at the forty-fifth, the same growth every boss after her will stand on.
 */

/**
 * Her mote: a chip of deep-water light that weaves on its course — the deep sea does not carry
 * anything straight.
 */
const MOTE = { radius: 7, visual: 'mote', tint: 0xb48cff, sway: 9, swayRate: 4 } as const;
/**
 * A steel feather of her wings: a pale edge thrown on a weaving course. Her wings cut what the
 * first winged one threw; here they are what she throws.
 */
const BLADE = { radius: 7, visual: 'shard', tint: 0xd8ccf2, sway: 5, swayRate: 3 } as const;
/**
 * Chimera's fireball: thrown slow, hung a beat, then dropping fast — and bursting into burning
 * embers mid-air over the open field.
 */
const FIREBALL = {
  radius: 10,
  visual: 'flame',
  tint: 0xffa63c,
  speed: 105,
  accel: 700,
  top: 500,
  hold: 0.5,
} as const;
/** An ember of that burst: a small flame drifting on a weaving course as it falls. */
const EMBER = { radius: 7, visual: 'flame', tint: 0xffa63c, sway: 7, swayRate: 5 } as const;
/**
 * The colour of her wings' own stroke (`lance`): the steel of the blades above, as the light of
 * the lane told of and of the edges that run in to strike it. A thrust reads only this off its
 * shot — nothing of it flies.
 */
const STEEL = { tint: 0xd8ccf2 } as const;

/**
 * The regions of her a ball can strike, with how tough each is and how much of her it is.
 *
 * The cut lays its discs over her (`tools/boss-cut/stages.py`), but its head / body / skirt are
 * cut for a cast of one posture: hers changes picture to picture — adrift, standing, arms wide,
 * kneeling — so the regions are read here off each disc's height instead, the way the shielded
 * one's were. All above the chin (her face, and the wings behind it) is her head; down to the
 * waist her body; below it her skirt — the dress and the wings where a picture spreads them, the
 * broad band the ball comes up through first.
 */
/**
 * The protocols strike her too — the laser's lane, the lance, the thunderhead, the blasts and
 * the shards a fight leaves behind (`combat.ts`) — so she asks for more blows than the ball-only
 * curve she stands on. Marked with the cast's own: one number for her, set against the gates in
 * `boss-balance.test.ts`.
 */
export const PROTOCOL_BLOWS = 3.5;

const TOTAL = Math.round(bossDurabilityAt(50) * PROTOCOL_BLOWS);

const REGION: Record<string, { defense: number; hp: number; weight: number; order: number }> = {
  // Her face and the wings behind it: small, high, and the mark of a good aim.
  head: { defense: 0.1, hp: Math.round(TOTAL * 0.2), weight: 0.2, order: 3 },
  // Her body between the chin and the waist.
  body: { defense: 0.2, hp: Math.round(TOTAL * 0.3), weight: 0.3, order: 2 },
  // Her dress and legs — and her wings where a picture spreads them: the broad band the ball
  // meets first, and most of the fight.
  skirt: { defense: 0.3, hp: Math.round(TOTAL * 0.5), weight: 0.5, order: 0 },
};

/** The chin and the waist, in figure units below the middle between her eyes. */
const CHIN = 12;
const WAIST = 62;

/** Every hitbox the cut laid over her, gathered by the region it belongs to. */
function partsOf(): CharacterPart[] {
  const byRegion = new Map<string, DiscAt[]>();
  for (const [cut, fx, fy, radius, live] of CHAOS_DISCS) {
    // The cut's side zones are her wing tips: they wear the broad band down as one, for a side
    // drawn by some pictures only is never a region the balls would have to finish alone.
    const region =
      cut === 'side.L' || cut === 'side.R' ? 'skirt' : fy < CHIN ? 'head' : fy < WAIST ? 'body' : 'skirt';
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

export const CHAOS: CharacterDef = {
  id: 'chaos',
  name: '漆黑之翼·卡奥斯',
  parts: partsOf(),
  // No shield and no core she is guarding: she is one drawing, worn all over.
  core: null,
  shield: null,
  // Six pictures: the nun adrift, the stance, the over-fed shattering, the wings grown back
  // cream, and the kneel with her arms open — the last standing while nothing of her is.
  stages: { until: [0.8, 0.6, 0.4, 0.25, 0.12] },
  // Her phases are her pictures exactly — this is the self-evolving program: every break of her
  // is a change she comes back from other, and the engine tears the next phase open the moment
  // the picture gives way. Each opening throws what that evolution is (see the `phase` attacks).
  phases: [0.8, 0.6, 0.4],
  // Figure units are measured off the pictures by her eyes, 13 apart (`stages.py`: a small face
  // over a wide frame of wings wants a finer unit than the cast's). Her frame is the widest of
  // the cast — the fourth and fifth pictures spread her wings end to end — so she hangs at a
  // little under the shielded one's size: her crown clear of the HUD, her wing tips inside the
  // walls, her hem fading out above the field.
  figure: 1.8,
  x: ARENA_W / 2,
  y: 205,
  swayX: 22,
  swayRate: 0.85,
  bobY: 5,
  bobRate: 1.1,
  tilt: 0.01,
  // Where her wings fold in on the great fireball: over her body, from the chin down. A ball
  // wider than a paddle gathered any higher would be a ball with her face behind it.
  heartDrop: 106,
  // The self-evolving cadence: her second phase is quicker than her first — the evolution works
  // — and her third falls back, the over-fed shattering of the picture it opens on — and her
  // last, the wings grown back, is the quickest of all.
  attackCd: [2.9, 2.4, 2.6, 2.0],
  attacks: [
    // ── The nun adrift: a child's probing. An aimed pair off her brow, dust shaken loose across
    // her wings, and the fireball that hangs a beat before it drops and bursts into embers — and
    // twice a round, the wings themselves: a lane told of where the paddle stood, and struck once. ──
    { kind: 'volley', from: ['head'], shots: 2, shot: MOTE },
    { kind: 'lance', from: ['skirt', ANY_PART], shot: STEEL },
    { kind: 'rain', from: ['body'], shots: 6, shot: MOTE },
    { kind: 'orb', from: ['skirt', 'body'], scatter: 4, shot: FIREBALL },
    { kind: 'lance', from: ['skirt', ANY_PART], shot: STEEL },
    // ── Her second picture is an evolution, and it opens with Medusa: the counter-perception
    // volley, a shot from every region of her at once in two waves — three muzzles a figure
    // apart, as if there were suddenly more of her than one. Then the steel of her wings as a
    // fan of edges, the curtain of her dust a column at a time, and Chimera proper: the
    // fireball thrown to burst into five burning embers over the open field. ──
    {
      kind: 'volley',
      from: ['head', 'body', 'skirt'],
      phase: 2,
      waves: 2,
      every: 0.5,
      cd: 2.5,
      shot: MOTE,
      cry: 'skillMedusa',
    },
    { kind: 'fan', from: ['skirt', ANY_PART], phase: 2, shots: 4, spread: 0.2, shot: BLADE },
    { kind: 'sweep', from: ['body', ANY_PART], phase: 2, gaps: 2, shot: MOTE },
    { kind: 'orb', from: ['body', ANY_PART], phase: 2, scatter: 5, shot: FIREBALL, cry: 'skillChimera' },
    { kind: 'volley', from: ['head'], shots: 2, shot: MOTE },
    // ── Her third is the over-fed shattering: the widest of her. Her wing blades close back on
    // their course into a cross, the fire marks spots low over the paddle's ground and bursts
    // where they stood, and her dust winds in three arms. Then what the over-feeding is for: her
    // wings fold in on the great fireball and let it go — once a round from here, for the rest of
    // the fight — and her thrust opens from one lane to a fan of three. ──
    { kind: 'arc', from: ['skirt', ANY_PART], phase: 3, shot: BLADE },
    { kind: 'bloom', from: ['body', ANY_PART], phase: 3, windup: 0.6, shot: EMBER },
    { kind: 'spiral', from: ['body', ANY_PART], phase: 3, windup: 0.45, shot: MOTE },
    // The ball is on the wing for about two and a half seconds after its gathering, and the
    // attack runs for exactly that long (`bossShots.ts`): her next is held until a breath after
    // it has come down, whatever her pace — what follows is the stroke of three lanes, and told
    // of while the ball was still on its way it would be laid about the paddle holding under it,
    // which could then keep the ball or the lanes and never both. The ball is one question,
    // asked on its own.
    { kind: 'inferno', from: ['body', ANY_PART], phase: 3, cry: 'skillInferno' },
    { kind: 'lance', from: ['skirt', ANY_PART], phase: 3, shots: 3, shot: STEEL },
    // ── Her last stand is the one she grew into: three pulses of the whole of her wings, one
    // after another — the self-evolving program's last word — and never again. Then the chain of
    // edges, each aimed anew as it leaves her. ──
    {
      kind: 'ring',
      from: ['body', ANY_PART],
      phase: 4,
      once: true,
      waves: 3,
      every: 0.55,
      cd: 2.5,
      shot: BLADE,
      cry: 'skillPandora',
    },
    { kind: 'stream', from: ['body', ANY_PART], phase: 4, waves: 7, shot: BLADE },
  ],
  color: 0xb48cff,
  // Her hold over the brick field is her mending: the deep water's pieces float back up into the
  // wall where it had come down — a row of it, a little faster once her third phase has come.
  reforge: { every: 11, late: 7, row: 18, count: 4 },
};
