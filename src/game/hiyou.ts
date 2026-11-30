import { CORE_LIGHT } from '../render/boss/hiyou/draw/body';
import { HIYOU_SCALE } from '../render/boss/hiyou/draw/pieces';
import type { BossPartId } from '../render/boss/types';
import { ARENA_W } from './config';
import { ANY_PART } from './bossShots';
import type { CharacterDef, CharacterPart } from './character';

/**
 * 樱之誓约·绯樱 as the fight sees her: a list of parts, each a disc the balls can hit, hung at a
 * fixed place on her figure — the one shape the simulation, the drawing and (one day) a set of
 * images all agree on.
 *
 * She is not made of bricks. Her parts live beside the brick list: the ball sweep takes them where
 * it takes the bricks, but damage, states, phases and what she says are hers, not the lattice's.
 * Nothing here knows how she is drawn — the renderer turns the same part states the fight produces
 * into a frame for whatever sheet she is made of. How a fight reads a page like this is
 * `character.ts`; the fight itself is `characterBoss.ts`.
 */

/** Figure units to world units: the same conversion the drawing uses, so parts sit on the picture. */
export const FIGURE = HIYOU_SCALE;

/** Where she stands: the anchor (top of the breastbone) rides at this x, this far down. */
export const HIYOU_X = ARENA_W / 2;
export const HIYOU_Y = 300;

/** One of her parts, hung at one place: the ten are each a single disc. */
export interface BossPart {
  id: BossPartId;
  /** Where the disc's middle lies on her figure, in figure units, about the anchor. */
  fx: number;
  fy: number;
  /** The disc's radius, in figure units. */
  radius: number;
  /** How much of every hit the armour turns away. */
  defense: number;
  /** The blows of the standard power it takes, before defence, to be worn through. */
  hp: number;
  /** Where in the drawing order it sits: what a ball hits first when discs overlap. */
  order: number;
}

/** The ten parts, with where they lie and how tough they are. Sizes in figure units. */
export const HIYOU_PARTS: readonly BossPart[] = [
  // The wings: a broad disc a side, over where the blades spread.
  { id: 'LeftWing', fx: -150, fy: -95, radius: 62, defense: 0.2, hp: 30, order: 0 },
  { id: 'RightWing', fx: 150, fy: -95, radius: 62, defense: 0.2, hp: 30, order: 0 },
  // The pauldrons, over the shoulder plates.
  { id: 'LeftShoulder', fx: -69, fy: -103, radius: 30, defense: 0.35, hp: 24, order: 1 },
  { id: 'RightShoulder', fx: 69, fy: -103, radius: 30, defense: 0.35, hp: 24, order: 1 },
  // The arms, hanging below the pauldrons.
  { id: 'LeftArm', fx: -72, fy: -25, radius: 22, defense: 0.25, hp: 20, order: 1 },
  { id: 'RightArm', fx: 72, fy: -25, radius: 22, defense: 0.25, hp: 20, order: 1 },
  // The head, small and high: hitting it is the mark of a good aim.
  { id: 'Head', fx: 0, fy: -176, radius: 34, defense: 0.1, hp: 18, order: 2 },
  // The body: the broadest target, behind everything.
  { id: 'Body', fx: 0, fy: -60, radius: 56, defense: 0.3, hp: 36, order: 0 },
  // The shield over the core, and the core itself, last of all.
  { id: 'CoreShield', fx: 0, fy: -70, radius: 34, defense: 0.5, hp: 40, order: 3 },
  { id: 'Core', fx: 0, fy: -70, radius: 16, defense: 0.4, hp: 50, order: 4 },
];

/** How much of the whole she is, each part: phases are cut on the share of parts still standing. */
export const PART_WEIGHT: Record<BossPartId, number> = {
  LeftWing: 0.09,
  RightWing: 0.09,
  LeftShoulder: 0.08,
  RightShoulder: 0.08,
  LeftArm: 0.07,
  RightArm: 0.07,
  Head: 0.08,
  Body: 0.2,
  CoreShield: 0.14,
  Core: 0.1,
};

/** The parts, in the order a ball meets them: the ones on top of the others first. */
export const HIT_ORDER: readonly BossPart[] = [...HIYOU_PARTS].sort((a, b) => b.order - a.order);

/**
 * The protocols strike her too — the laser's lane, the lance, the thunderhead, the blasts and the
 * shards her reforge leaves behind (`combat.ts`) — so she asks for more blows than the ball-only
 * fight her parts were cut from. One number for her, set against the gates in
 * `boss-balance.test.ts`.
 */
const PROTOCOL_BLOWS = 1.5;

/** She as a fight reads her. */
export const HIYOU: CharacterDef = {
  id: 'hiyou',
  name: '樱之誓约·绯樱',
  parts: HIYOU_PARTS.map((part): CharacterPart => ({
    id: part.id,
    discs: [{ fx: part.fx, fy: part.fy, radius: part.radius }],
    defense: part.defense,
    hp: Math.round(part.hp * PROTOCOL_BLOWS),
    weight: PART_WEIGHT[part.id]!,
    order: part.order,
  })),
  core: 'Core',
  shield: 'CoreShield',
  figure: FIGURE,
  x: HIYOU_X,
  y: HIYOU_Y,
  swayX: 36,
  swayRate: 0.9,
  bobY: 5,
  bobRate: 1.7,
  tilt: 0.025,
  // She gets quicker on her feet as she loses parts — and quicker still for how long her round
  // grows: from her second phase on she has four times what she had whole to get through.
  attackCd: [2.7, 2.2, 1.8, 1.4],
  // Her wings volley, and her core's heavy orb bursts into scatter shots — wider late. She is the
  // last boss of the campaign, and from her second phase on she is the first to throw what moves
  // (`bossShots.ts`, the flight modules): petals that curl back into a cross, darts that drift and
  // then dash, a weave of petals, a spiral wound from her core, and two that steer towards the
  // paddle. Each arrives where it can be blocked — read the curl, be under the dart when it lands,
  // step out of the seekers' way once they have straightened.
  attacks: [
    { kind: 'volley', from: ['LeftWing', 'RightWing'], shots: 2 },
    {
      kind: 'orb',
      from: ['Core'],
      scatter: 8,
      scatterLate: 10,
      shot: { radius: 16, visual: 'orb', fuse: 1.15 },
    },
    // Second phase: petals thrown wide that close back over their course into a cross, and three
    // darts from under her hat that hang in the air, then come down fast — a tight cluster, so
    // that where they were aimed at is one place to be, not three: a cluster a third wider let
    // the outermost through unless the paddle stood centred on the middle one to within twenty.
    { kind: 'arc', from: ['Body', ANY_PART], phase: 2, shots: 4, shot: { radius: 8, visual: 'shard' } },
    {
      kind: 'fan',
      from: ['Head', ANY_PART],
      phase: 2,
      shots: 3,
      spread: 0.06,
      shot: { radius: 8, visual: 'dart', speed: 110, accel: 900, top: 560, hold: 0.8 },
    },
    // Third: petals bursting out all round her body — the arc under her comes down first, and the
    // gathering of light that tells of it is the time to get under her, where the one thrown
    // straight up comes back to off the ceiling; petals rained loose that weave as they fall; a
    // spiral of three arms wound from her core; and two seekers that chase for a moment and then
    // fly straight.
    {
      kind: 'ring',
      from: ['Body', ANY_PART],
      phase: 3,
      windup: 0.45,
      shot: { radius: 8, visual: 'mote', tint: 0xff8ae0 },
    },
    {
      kind: 'rain',
      from: ['Body', ANY_PART],
      phase: 3,
      shots: 5,
      shot: { radius: 8, visual: 'mote', tint: 0xff8ae0, sway: 46, swayRate: 4 },
    },
    {
      kind: 'spiral',
      from: ['Core', ANY_PART],
      phase: 3,
      every: 0.28,
      shot: { radius: 8, visual: 'mote', tint: 0xff8ae0 },
    },
    {
      kind: 'fan',
      from: ['Head', ANY_PART],
      phase: 3,
      shots: 2,
      spread: 1,
      shot: { radius: 8, visual: 'seeker', seek: 1.2, turn: 1.6, speed: 240 },
    },
    // And the marks: spots of light told of low over where the paddle stands, each bursting into
    // a shower of petals that falls where the spot stood — hers to tell the ground itself.
    {
      kind: 'bloom',
      from: ['Body', ANY_PART],
      phase: 3,
      shot: { radius: 6, visual: 'mote', tint: 0xff8ae0 },
    },
    // Her last stand, the moment her last phase opens and never again: the storm — three arms of
    // petals wound eight times round from her core, told of by a longer gathering of light. Every
    // attack she keeps for a late phase ends its parts with "whatever she has left": her head is
    // the first to go, and what she keeps for her third phase must not go with it.
    {
      kind: 'spiral',
      from: ['Core', ANY_PART],
      phase: 4,
      once: true,
      shots: 3,
      waves: 8,
      every: 0.22,
      rotate: 0.5,
      windup: 0.6,
      shot: { radius: 8, visual: 'mote', tint: 0xff8ae0 },
    },
  ],
  color: 0xff5fd8,
  reforge: null,
};

/** The blows a state of one of her parts takes. */
export const hitsPerState = (part: BossPart): number => Math.max(1, Math.round(part.hp / 3));

/** Where her core's light falls, in figure units about the anchor: the same light the drawing throws. */
export const CORE_AT = { x: 0, y: -70 - 6 };
export const CORE_LIGHT_REACH = CORE_LIGHT.reach;
