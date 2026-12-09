import { ARENA_W } from './config';
import { ANY_PART } from './bossShots';
import { FLORE_DISCS } from '../render/boss/flore/layout';
import { bossDurabilityAt } from './character';
import type { CharacterDef, CharacterPart, DiscAt } from './character';

/**
 * 繁花·苏棠 as the fight sees her: the campaign's sixth character boss, on the thirtieth
 * level — the first past the old end. Where 灼华 hangs lanterns and 诺瓦 looms in steel, she is
 * the garden itself: everything of hers drifts and blooms. Her five pictures are her five
 * expressions, worn through in the order they were drawn — awake, serene, crying out, wincing,
 * dizzy — no wound anywhere in them, only the comic grammar of being hit (impact stars, a
 * dazed swirl), which is what the platform's imagery rules ask of her.
 *
 * Her durability comes from the loop's own curve (`bossDurabilityAt`): one more step than 诺瓦
 * at the twenty-fifth, the same growth every boss after her will stand on.
 */

/** Her petals: soft rose rounds that flutter on the way down — nothing of hers is an edge. */
const PETAL = { radius: 7, visual: 'petal', tint: 0xffb7d5 } as const;
/** The hung bud: thrown slow from her vine arm, held a beat, then dropping fast — and bursting
 * into its scatter of petals mid-air, the way a bud does. */
const BUD = { ...PETAL, radius: 9, speed: 110, accel: 720, top: 520, hold: 0.55 } as const;

/**
 * The regions of her a ball can strike, with how tough each is and how much of her it is.
 *
 * The same broad parts as 薇斯珀's cut — head, body, skirt, and what hangs at either side (her
 * long hair) — laid over her by `tools/boss-cut/stages.py`. A part wears by the blow, not by
 * the damage (`characterBoss.ts`), so `hp` is blows; her weight follows her durability, so the
 * gauge moves evenly however the player aims. Her skirt is the broad band behind everything;
 * her hair sides are small and cost a few blows each.
 */
/**
 * The protocols strike her too — the laser's lane, the lance, the thunderhead, the blasts and
 * the shards her garden leaves behind (`combat.ts`) — so she asks for more blows than the
 * ball-only curve she stands on. One number for her, set against the gates in
 * `boss-balance.test.ts`. 2026-11-30, nearly doubled for the knockback cap
 * (`characterBoss.ts`): her broad skirts were walked off the field under fire and half the
 * fight missed; with every part staying where it hangs the bot was through her twice too
 * soon, and this is the pacing the fight was tuned at, by measurement.
 */
export const PROTOCOL_BLOWS = 3.3;

const TOTAL = Math.round(bossDurabilityAt(30) * PROTOCOL_BLOWS);

const REGION: Record<string, { defense: number; hp: number; weight: number; order: number }> = {
  // Her head under its flower crown: small, high, and the mark of a good aim.
  head: { defense: 0.1, hp: Math.round(TOTAL * 0.145), weight: 0.145, order: 3 },
  // Her body: where the ball lands once the skirt has gone.
  body: { defense: 0.2, hp: Math.round(TOTAL * 0.17), weight: 0.17, order: 2 },
  // Her petal skirt, and the long hair that falls into its silhouette: the broadest band of
  // her, behind everything — most of the fight. One region, though the cut lays discs at
  // either side of her: her hair hangs beside the skirt in most of her pictures, and a side
  // that is drawn by some pictures only would be one the balls could never finish alone.
  skirt: { defense: 0.3, hp: Math.round(TOTAL * 0.685), weight: 0.685, order: 0 },
};

/** Every hitbox the cut laid over her, gathered by the region it belongs to. */
function partsOf(): CharacterPart[] {
  const byRegion = new Map<string, DiscAt[]>();
  for (const [cut, fx, fy, radius, live] of FLORE_DISCS) {
    // The cut's side zones are her hair, and hang beside the skirt: they wear it down as one.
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

export const FLORE: CharacterDef = {
  id: 'flore',
  name: '繁花·苏棠',
  parts: partsOf(),
  // No shield and no core she is guarding: she is one drawing, worn all over.
  core: null,
  shield: null,
  // Five pictures, each giving way at a tenth of her: awake, serene, crying out, wincing,
  // dizzy — the last standing while nothing of her is.
  stages: { until: [0.8, 0.6, 0.4, 0.2] },
  // Her phases fall where her pictures change — 0.6 and 0.4 are picture changes, and her last
  // opens at 0.22, a shade before her darkest picture, so her last stand plays while she is
  // still on her feet.
  phases: [0.6, 0.4, 0.22],
  // Figure units are measured off the pictures by her eyes, 20 apart (`stages.py`). She is a
  // full-length standing drawing like 灼华 and hangs as close: about 640 world units tall,
  // her crown clear of the HUD and her hem fading out above the field.
  figure: 2.2,
  x: ARENA_W / 2,
  y: 222,
  swayX: 24,
  swayRate: 0.8,
  bobY: 5,
  bobRate: 1.15,
  tilt: 0.01,
  // The deepest wall hits with the deepest tempo: a beat sooner in every phase than her peers,
  // so her rotations come round often enough to feel like a garden in wind, not a skirmish.
  attackCd: [2.6, 2.2, 1.9, 1.6],
  attacks: [
    // Everything of hers drifts and blooms: aimed volleys off her hair, petals shaken loose,
    // and the hung bud that bursts into its scatter mid-air. The volleys come off her hair
    // while it stands; a volley with an any-part fallback fires from every part she has left.
    // (The cut's side zones fold into her skirt region — `partsOf` — so `side.R` named no
    // part and both volleys sat silent; 2026-12-09 they aim at the skirt again.)
    { kind: 'volley', from: ['skirt'], shots: 2, shot: PETAL },
    { kind: 'rain', from: ['head'], shots: 6, shot: PETAL },
    { kind: 'orb', from: ['side.L', 'body'], scatter: 5, shot: BUD },
    // A drifting fan: petals thrown wide of the course that sway home as they close — her fan
    // sways the way 灼华's embers do, a quarter as wide again as the plain fan.
    {
      kind: 'fan',
      from: ['head', ANY_PART],
      shots: 4,
      spread: 0.22,
      shot: { ...PETAL, sway: 12, swayRate: 4.2 },
    },
    // Her signature: the bloom — spots of light told of low over the paddle, each bursting
    // into a small shower of petals where it stood. From her second phase; the leaving is the
    // defence, and the marks say where from.
    { kind: 'bloom', from: ['body', ANY_PART], phase: 2, shot: PETAL },
    { kind: 'volley', from: ['skirt'], shots: 2, shot: PETAL },
    // The closing cross of vine-light that curls back on its course: fifteenth-level stuff,
    // hers by the ladder the moment she stands.
    { kind: 'arc', from: ['skirt', ANY_PART], shot: PETAL },
    // From her third phase the garden turns: the three-armed spiral of petals, told of by a
    // gathering of light; and the lanes of light told of where they will fall — the move that
    // is met by leaving, which she shares with the deepest of her peers.
    { kind: 'spiral', from: ['body', ANY_PART], phase: 3, windup: 0.45, shot: PETAL },
    { kind: 'laser', from: ['body', ANY_PART], phase: 3, shots: 2, cd: 3.5, windup: 0.7 },
    // Her last stand opens with the garden, not the storm: every mark lit at once, blooming
    // one after another — and never again. Then the nine-petal chain follows on a short
    // breath, and the fight is all storm from there.
    { kind: 'bloom', from: ['body', ANY_PART], phase: 4, once: true, shots: 6, shot: PETAL },
    { kind: 'stream', from: ['body', ANY_PART], phase: 4, once: true, waves: 9, shot: PETAL },
  ],
  color: 0xff9ec7,
  reforge: { every: 12, late: 8, row: 18, count: 4 },
};
