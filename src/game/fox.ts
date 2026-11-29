import { ARENA_W } from './config';
import { ANY_PART } from './bossShots';
import { FOX_DISCS } from '../render/boss/fox/layout';
import type { CharacterDef, CharacterPart, DiscAt } from './character';

/**
 * 焰狐巫女·灼华 as the fight sees her: the first boss of the fourth chapter, and the second
 * shown as one whole picture a stage of her fight rather than drawn part by part. Where 薇斯珀
 * throws warm and straight, she throws cold and wandering: every shot of hers is a foxfire —
 * an ember that drifts, hangs, and only then comes down.
 *
 * The fight is the same fight as the others — regions of her the ball can hit, each with a
 * durability, worn through as they are struck — but here the regions are the broad parts of one
 * drawing (her masked head, her armoured body, her long hakama, and the nine tails that fan out
 * to either side of her), laid over her by `tools/boss-cut/stages.py`, and what the player sees
 * is the picture changing whole as she is worn down: standing, leaning in, masked.
 */

/** The foxfire every attack of hers throws: cold azure, drifting, and hung before it dashes. */
const FOXFIRE = { radius: 7, visual: 'foxfire', tint: 0x9adfff } as const;
/** The hung lantern: thrown slow, then dashing down its course once its hold is spent. */
const LANTERN = { ...FOXFIRE, radius: 8, speed: 110, accel: 800, top: 540, hold: 0.6 } as const;

/**
 * The regions of her a ball can strike, with how tough each is and how much of her it is.
 *
 * A part wears by the blow, not by the damage (`characterBoss.ts`), so `hp` is blows: multiball
 * wears her down faster, a heavier ball only scores more. Her weight follows her durability — a
 * blow costs her the same share of her figure wherever it lands — so the gauge moves with the
 * blows and the pictures change evenly, however the player aims. Her head and body are reached
 * around her skirt, and no faster than it wears; her tails are small and drawn by some pictures
 * only, so they cost a few blows each.
 */
const REGION: Record<string, { defense: number; hp: number; weight: number; order: number }> = {
  // Her head under its fox mask: small, high, and the mark of a good aim.
  head: { defense: 0.1, hp: 14, weight: 0.12, order: 3 },
  // Her armoured body: the broadest band of her, drawn whole in every picture — the backbone of
  // the fight, and what the ball finds however little else of her is left standing.
  body: { defense: 0.2, hp: 60, weight: 0.5, order: 2 },
  // Her hakama: the lowest band, where the balls arrive first — the opening stretch of the fight.
  // Her last two pictures lean away from it, so it carries less of her than 薇斯珀's gown did.
  skirt: { defense: 0.3, hp: 34, weight: 0.285, order: 0 },
  // The nine tails, fanned to either side of her: small, and a few blows each — her throwing
  // lights, not her substance. One region, though the cut lays discs on the left tails in her
  // first picture and on the right ones after: her last pictures lean away from the left, and a
  // region with no live discs where she still has health would be one the balls could never
  // finish.
  tails: { defense: 0.25, hp: 9, weight: 0.095, order: 1 },
};

/**
 * The protocols strike her too — the laser's lane, the lance, the thunderhead, the blasts and the
 * shards her lanterns leave behind (`combat.ts`) — so she asks for more blows than the ball-only
 * fight her regions were cut from. One number for her, set against the gates in
 * `boss-balance.test.ts`.
 */
const PROTOCOL_BLOWS = 2;

/**
 * Every hitbox the cut laid over her, gathered by the region it belongs to. The cut's left and
 * right tail discs both belong to her one tails region (`REGION`).
 */
function partsOf(): CharacterPart[] {
  const byRegion = new Map<string, DiscAt[]>();
  for (const [cut, fx, fy, radius, live] of FOX_DISCS) {
    const region = cut === 'side.L' || cut === 'side.R' ? 'tails' : cut;
    const list = byRegion.get(region) ?? [];
    // Solid where a picture draws it and nowhere else: the cut says which pictures those are.
    list.push({ fx, fy, radius, live });
    byRegion.set(region, list);
  }
  return Object.entries(REGION).map(([id, tune]) => ({
    id,
    discs: byRegion.get(id) ?? [],
    ...tune,
    hp: Math.round(tune.hp * PROTOCOL_BLOWS),
  }));
}

export const FOX: CharacterDef = {
  id: 'fox',
  name: '焰狐巫女·灼华',
  parts: partsOf(),
  // No shield and no core she is guarding: she is one drawing, worn all over.
  core: null,
  shield: null,
  // Three pictures: each gives way at a share of how much of her is standing, the last when
  // nothing is. The mask comes on with the third: her last stretch is her fullest.
  stages: { until: [0.7, 0.4] },
  // Her phases fall where her pictures change — the second picture is her second phase — and
  // her last opens while her body still stands (0.35), so what is left of her then is a broad
  // band the balls find without being aimed, not a masked head they never touch. Cut on parts
  // torn off whole instead, five broad regions would keep her in her second phase until the end.
  phases: [0.7, 0.5, 0.35],
  // Figure units are measured off the pictures with her eyes 20 apart. Hers is a full-length
  // standing drawing and hangs close: about 380 world units across, her tails clear of the HUD
  // and her hem fading out well above the field.
  figure: 1.25,
  x: ARENA_W / 2,
  y: 200,
  swayX: 24,
  swayRate: 0.9,
  bobY: 5,
  bobRate: 1.2,
  tilt: 0.01,
  attackCd: [3.0, 2.6, 2.2, 2.4],
  attacks: [
    // Every shot of hers wanders: the volleys sway on their course, the sheaf sways home as it
    // closes, and her own pattern — the lanterns — hangs where it was aimed before it dashes.
    // The volleys come off her tails while they stand; once both are gone they pass her by —
    // a volley with an any-part fallback fires from every part she has left, and grows as she
    // is torn — and the rain takes over, thrown from whatever stands.
    {
      kind: 'volley',
      from: ['tails'],
      shots: 2,
      shot: { ...FOXFIRE, sway: 24, swayRate: 3.6 },
    },
    { kind: 'lanterns', from: ['body', 'skirt', ANY_PART], shots: 3, shot: LANTERN },
    {
      kind: 'volley',
      from: ['tails'],
      shots: 2,
      shot: { ...FOXFIRE, sway: 24, swayRate: 3.6 },
    },
    // A sheaf of embers thrown wide of the course and swaying home: a fan of foxfire that closes
    // on the paddle as it wanders. Hers is a quarter as wide again as the plain fan, and every
    // shot of it still lands within a paddle's reach of the aim.
    {
      kind: 'fan',
      from: ['head', ANY_PART],
      shots: 4,
      spread: 0.24,
      level: 10,
      shot: { ...FOXFIRE, sway: 12, swayRate: 4.4 },
    },
    // From her second phase the lanterns come two waves at a time, the second from wherever she
    // still stands when it leaves.
    { kind: 'lanterns', from: ['body', ANY_PART], shots: 4, waves: 2, phase: 2, shot: LANTERN },
    // Her last stand, thrown the moment the fourth phase opens and never again: every lantern
    // she has, hung overhead at once and dashing down one after another.
    { kind: 'lanterns', from: ['body', ANY_PART], shots: 9, phase: 4, once: true, shot: LANTERN },
  ],
  color: 0x9adfff,
  reforge: { every: 12, late: 8, row: 18, count: 4 },
};
