import { ARENA_W } from './config';
import { ANY_PART } from './bossShots';
import { HIYORI_DISCS } from '../render/boss/hiyori/layout';
import { bossDurabilityAt } from './character';
import type { CharacterDef, CharacterPart, DiscAt } from './character';

/**
 * 古钟之风·日和 as the fight sees her: the campaign's eleventh character boss, on the fifty-fifth
 * level — the one who was a dreamer before she was anything, and asked to be made into what she is
 * so that she could go on dreaming the same dream. She is the gentlest of the cast and the
 * weatheriest: nothing of hers is thrown hard, and all of it is air and light.
 *
 * Everything of hers is two devices. The weather one (Demeter) is the wind: her staff swings and a
 * gale crosses the whole field, bending every ball in the air towards its own course for as long
 * as it blows (`gale`) — the one thing she does that costs nothing, blocks nothing and is met by
 * nothing, because weather is not an attack. The clock on her back is the other: a lane told of
 * where the paddle stood and struck by lightning (`bolt`), met the way any lane is — the paddle
 * holding it takes nothing — and from her third phase the two together (`tempest`): a wind
 * rising under three lanes of lightning, laid about where the paddle stood.
 *
 * What else she is: white plumes shaken loose across her wings that drift as they fall; crescents
 * of wind thrown in fans and curls; and the bells off her hair, thrown to hang a beat and drop.
 * Twice over she keeps a device of her own that is not an attack. Her clock's defence — a solid
 * cube of space about her that any blow breaks a face of before it reaches her (`ward`, six
 * faces, the cube's own). And its time: the first time her last picture shows — eyes shut, the
 * staff out of her hand — the clock hangs, then turns back. What was torn and worn a breath ago
 * stands again and the picture before returns in its place (`rewind`). Once: she asked to dream
 * the same dream one more time, and the fight grants her that once.
 *
 * Her six pictures are her wearing down, in the order it happens: standing calm, standing warned,
 * leaning in with the staff, thrown back with a cry, hunched on the staff, fallen back with her
 * eyes shut. No wound is anywhere in them; what changes is her footing and her face.
 *
 * Her durability comes from the loop's own curve (`bossDurabilityAt`): one more step than
 * 卡奥斯 at the fiftieth, the same growth every boss after her will stand on.
 */

/**
 * A white plume off her wings: it drifts as it goes, rocking on its course — the softest shot the
 * cast throws, and the one her first picture is made of.
 */
const PLUME = { radius: 7, visual: 'plume', tint: 0xfff2f6, sway: 7, swayRate: 4 } as const;
/**
 * A crescent of wind: a pale curved edge thrown on a weaving course. Where the plume drifts, this
 * cuts — the staff's own air, and what her fans and spirals are made of.
 */
const GUST = { radius: 7, visual: 'gust', tint: 0xbfefff, sway: 5, swayRate: 3 } as const;
/**
 * One of the bells off her hair: thrown slow, hung a beat, then dropping fast — and breaking into
 * chimes mid-air over the open field.
 */
const BELL = {
  radius: 10,
  visual: 'bell',
  tint: 0xffd76a,
  speed: 110,
  hold: 0.45,
  accel: 650,
  top: 420,
} as const;
/** A chime of that break: a small gold note drifting on a weaving course as it falls. */
const CHIME = { radius: 6, visual: 'bell', tint: 0xffe7a8, sway: 6, swayRate: 6 } as const;
/**
 * The colour of her wind (`gale`): the crescent's own, for the light that gathers at her staff
 * before it swings. A gale reads only this off its shot — nothing of it flies.
 */
const WIND = { tint: 0xbfefff } as const;
/**
 * The colour of her clock's lightning (`bolt`, `tempest`): the gold of the bells, for the lane
 * told of and the bolt that comes down it.
 */
const LIGHT = { tint: 0xffe36b } as const;

/**
 * The regions of her a ball can strike, with how tough each is and how much of her it is.
 *
 * The cut lays its discs over the whole of her (`tools/boss-cut/stages.py`, one region: her wings
 * run the width of every picture, and bands of her own would cover one and leave the other thin).
 * They are sorted here by height instead, the way the deep-sea one's were: all above the chin —
 * her face, and the wings behind it — is her head; down to the waist her body; below it her
 * skirt, the dress and the broad spread of her wings, the band the ball comes up through first.
 */
/**
 * The protocols strike her too — the laser's lane, the thunderhead, the blasts and the shards a
 * fight leaves behind (`combat.ts`) — so she asks for more blows than the ball-only curve she
 * stands on. Marked with the cast's own: one number for her, set against the gates in
 * `boss-balance.test.ts`. Hers is under her sisters' by a share, for her clock gives back a
 * fifth of her once a fight (`rewind`): what a fight spends on her is this times the curve, and
 * then a little of it again.
 */
export const PROTOCOL_BLOWS = 3;

const TOTAL = Math.round(bossDurabilityAt(55) * PROTOCOL_BLOWS);

const REGION: Record<string, { defense: number; hp: number; weight: number; order: number }> = {
  // Her face and the wings behind it: small, high, and the mark of a good aim.
  head: { defense: 0.1, hp: Math.round(TOTAL * 0.2), weight: 0.2, order: 3 },
  // Her body between the chin and the waist.
  body: { defense: 0.2, hp: Math.round(TOTAL * 0.3), weight: 0.3, order: 2 },
  // Her dress and legs, and her wings where they spread: the broad band the ball meets first,
  // and most of the fight.
  skirt: { defense: 0.3, hp: Math.round(TOTAL * 0.5), weight: 0.5, order: 0 },
};

/** The chin and the waist, in figure units below the middle between her eyes. */
const CHIN = 12;
const WAIST = 42;

/** Every hitbox the cut laid over her, gathered by the region it belongs to. */
function partsOf(): CharacterPart[] {
  const byRegion = new Map<string, DiscAt[]>();
  for (const [, fx, fy, radius, live] of HIYORI_DISCS) {
    const region = fy < CHIN ? 'head' : fy < WAIST ? 'body' : 'skirt';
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

export const HIYORI: CharacterDef = {
  id: 'hiyori',
  name: '古钟之风·日和',
  parts: partsOf(),
  // No shield and no core she is guarding: she is one drawing, worn all over.
  core: null,
  shield: null,
  // Six pictures: standing calm, standing warned, leaning in, thrown back, hunched on the staff,
  // fallen back with her eyes shut — the last standing while nothing of her is.
  stages: { until: [0.8, 0.6, 0.4, 0.25, 0.12] },
  // Her phases are her pictures exactly: each time a picture gives way she is somewhere new in
  // the fight, and the engine opens the next phase on the spot. What each phase opens with is
  // written on the `phase` attacks.
  phases: [0.8, 0.6, 0.4],
  // Figure units are measured off the pictures by her eyes, 13 apart (`stages.py`: a small face
  // over the widest frame of wings of the cast wants the finer unit). Her frame is the widest
  // there is — the fourth and fifth pictures spread her end to end — so she hangs a little under
  // the deep-sea one's size: her wing tips a stride inside the walls, her hem well above the
  // field.
  figure: 1.38,
  x: ARENA_W / 2,
  y: 200,
  swayX: 18,
  swayRate: 0.9,
  bobY: 5,
  bobRate: 1.1,
  tilt: 0.01,
  // Where the light gathers before her staff swings: over her body, below the chin. Her lips
  // are a breath under her eyes — a small face, measured close.
  mouthDrop: 12,
  heartDrop: 26,
  // Her pace: gentle while she stands calm, and quicker each time a picture gives way — the last
  // the quickest, for the one who asked to dream it again does not waste the time she was given.
  attackCd: [2.8, 2.4, 2.1, 1.9],
  attacks: [
    // ── Standing calm: the weather one, idly. An aimed pair of plumes off her brow, her staff's
    // first swing — a wind across the whole field — plumes shaken loose across her wings, and the
    // air off her staff in a short fan. ──
    { kind: 'volley', from: ['head'], shots: 2, shot: PLUME },
    { kind: 'gale', from: ['body', ANY_PART], shot: WIND, cry: 'skillGale' },
    { kind: 'rain', from: ['body', ANY_PART], shots: 6, shot: PLUME },
    { kind: 'fan', from: ['skirt', ANY_PART], shots: 3, spread: 0.2, shot: GUST },
    // ── Her second picture is her warned, and it opens with the clock: the first bolt, a lane
    // told of where the paddle stood and struck out of the wheel on her back. Then her plumes
    // curling back over their course, the wind again and longer, a bell thrown to break into
    // chimes over the open field, and the bolt once more. ──
    { kind: 'bolt', from: ['head', ANY_PART], phase: 2, cd: 1.6, shot: LIGHT, cry: 'skillBolt' },
    { kind: 'arc', from: ['skirt', ANY_PART], phase: 2, shots: 4, spread: 1.2, shot: PLUME },
    { kind: 'gale', from: ['body', ANY_PART], phase: 2, dur: 2.8, shot: WIND },
    { kind: 'orb', from: ['body', ANY_PART], phase: 2, scatter: 4, shot: BELL },
    { kind: 'volley', from: ['head'], shots: 2, shot: PLUME },
    { kind: 'bolt', from: ['head', ANY_PART], phase: 2, shot: LIGHT },
    // ── Her third is thrown back with a cry, and the two devices come together: the storm — a
    // wind rising under three lanes of lightning. Then her wind in three winding arms, her bells
    // marked low over the paddle's ground, two bolts at once, and a hose of plumes that follows
    // whoever stands still under it. ──
    { kind: 'tempest', from: ['body', ANY_PART], phase: 3, cd: 2.4, shot: LIGHT, cry: 'skillTempest' },
    { kind: 'spiral', from: ['body', ANY_PART], phase: 3, windup: 0.45, shot: GUST },
    { kind: 'bloom', from: ['skirt', ANY_PART], phase: 3, windup: 0.6, shot: CHIME },
    { kind: 'bolt', from: ['head', ANY_PART], phase: 3, shots: 2, shot: LIGHT },
    { kind: 'stream', from: ['head', ANY_PART], phase: 3, waves: 6, shot: PLUME },
    { kind: 'gale', from: ['body', ANY_PART], phase: 3, dur: 2.8, shot: WIND },
    // ── Her last is hunched on the staff, and then fallen back. Three bolts laid about where the
    // paddle stood, the storm again and longer, the curtain of her air a column at a time, and
    // plumes from every region of her at once in two waves. ──
    { kind: 'bolt', from: ['head', ANY_PART], phase: 4, shots: 3, shot: LIGHT },
    { kind: 'tempest', from: ['body', ANY_PART], phase: 4, dur: 3.6, shot: LIGHT },
    { kind: 'sweep', from: ['skirt', ANY_PART], phase: 4, gaps: 2, shot: GUST },
    {
      kind: 'volley',
      from: ['head', 'body', 'skirt'],
      phase: 4,
      waves: 2,
      every: 0.5,
      cd: 2.2,
      shot: PLUME,
    },
  ],
  color: 0xbfefff,
  // Her hold over the brick field is her clock's: every so often a patch of the ground is turned
  // back to what it was, and a row of what was broken stands in it again — a little sooner once
  // her third phase has come.
  reforge: { every: 13, late: 9, row: 18, count: 4 },
  // The clock's defence: a cube of solid space about her, six faces, one gone for every blow it
  // takes for her. Not one of her attacks — it runs on its own clock, the way her ground does.
  ward: { first: 8, every: 17, dur: 5, faces: 6, shape: 'cube', cry: 'skillCube' },
  // The clock's time: the first time her last picture shows — eyes shut, the staff out of her
  // hand — the wheel hangs a breath and turns back to the picture before, a quarter of her
  // standing again. Once.
  rewind: { stage: 5, to: 0.25, delay: 1.6, cry: 'skillRewind' },
};
