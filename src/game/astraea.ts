import { ARENA_W } from './config';
import { ANY_PART } from './bossShots';
import { ASTRAEA_DISCS } from '../render/boss/astraea/layout';
import { bossDurabilityAt } from './character';
import type { CharacterDef, CharacterPart, DiscAt } from './character';

/**
 * 黄金之翼·阿斯特蕾亚 as the fight sees her: the campaign's ninth character boss, on the
 * forty-fifth level — the last of the three who came through the crack in the sky, and the one
 * sent after the first two. She is close combat and nothing else: the quickest of the cast to
 * raise a hand, and the only one who cannot aim. Nothing of hers is thrown true — her light
 * slashes weave on their course, her leaps land where the paddle stood a breath ago, her lunges
 * are committed the moment they leave her — and every big chain of hers ends in a long pause
 * while she gets her breath back. Her great sword is her one big thing: from her third phase the
 * ground where the paddle stands is lit where it stands — one paddle wide, lit for a long breath
 * before anything moves — and then a blade of blue-white light, the colour of her shield and
 * not of her gold, falls the lane and is planted in it. It stands there striking on the beat
 * until it is spent, and no ball crosses it while it does: what flies into it is lost, and comes
 * back from the paddle. Committed to the ground it was lit over, and met by leaving it. What is
 * hers alone otherwise is her shield: a part of her like any other, hard and not worth the
 * breaking, that comes off her the moment her third phase opens whether anybody broke it or
 * not — and takes her shield arm's two throws with it.
 *
 * Her six pictures are her story in the order it was told: the arrival, the stance, the shield
 * cracking, the shield gone, the kneel, the rice ball. No wound is anywhere in them; what wears
 * is the shield and the plating.
 *
 * Her durability comes from the loop's own curve (`bossDurabilityAt`): one more step than 妮姆芙
 * at the fortieth, the same growth every boss after her will stand on.
 */

/**
 * Her light slash: golden, and quickening as it flies — hers is the acceleration type — and
 * weaving on its course, because she cannot compute a straight line. The wobble is the tell that
 * these are nobody's aim.
 */
const SLASH = {
  radius: 7,
  visual: 'blade',
  tint: 0xffc23c,
  speed: 170,
  accel: 620,
  top: 540,
  sway: 14,
  swayRate: 4,
} as const;
/**
 * The same edge on a course that has to keep its time: her leaps and her closing cross are
 * reckoned to land where they were thrown, and a blade that quickened would get there early.
 */
const EDGE = { radius: 7, visual: 'blade', tint: 0xffc23c } as const;
/** A lunge: thrown slow, hung a breath, then darting — committed to the course it left on. */
const DASH = { radius: 9, visual: 'dart', tint: 0xffc23c, hold: 0.4, accel: 1000, top: 640 } as const;
/** Her shield, thrown: a blue light hung a beat, then dropped fast — bursting into slashes. */
const AEGIS = {
  radius: 11,
  visual: 'mote',
  tint: 0x7fb8ff,
  speed: 120,
  hold: 0.5,
  accel: 800,
  top: 520,
} as const;
/** A shard of the shield, as it comes off her. */
const SHARD = { radius: 7, visual: 'shard', tint: 0x7fb8ff } as const;
/**
 * Her great sword, called down from her third phase: not a projectile but a lane — told of where
 * the paddle stands, then fallen and standing — so it names no radius and no painter, only its
 * light. It is her shield's blue and not her gold, with a white heart: the one thing of hers
 * that is not thrown, and the one that does not let a ball through.
 */
const GREAT_SWORD = { tint: 0x6cbcff } as const;

/**
 * The regions of her a ball can strike, with how tough each is and how much of her it is.
 *
 * The cut lays its discs over her (`tools/boss-cut/stages.py`), but its head / body / skirt are
 * cut for a cast without wings: hers fill the top third of her, so the regions are read here off
 * each disc's height instead — all above the chin (the face, and the upper wings behind it) is
 * her head, down to the waist her body, below it her skirt — and her shield is laid over the
 * discs it covers rather than carved out of them (see `partsOf`).
 *
 * A part wears by the blow, not by the damage (`characterBoss.ts`), so `hp` is blows. Her shield
 * asks for more than twice the blows its share of the gauge is worth: breaking it by hand is
 * three times the work of waiting for her third phase to take it off, which it does whatever
 * anybody does.
 */
/**
 * The protocols strike her too — the laser's lane, the lance, the thunderhead, the blasts and
 * the shards a fight leaves behind (`combat.ts`) — so she asks for more blows than the ball-only
 * curve she stands on. One number for her, set against the gates in `boss-balance.test.ts`.
 */
export const PROTOCOL_BLOWS = 2.7;

const TOTAL = Math.round(bossDurabilityAt(45) * PROTOCOL_BLOWS);

const REGION: Record<string, { defense: number; hp: number; weight: number; order: number }> = {
  // Her shield: laid over her right side while the first three pictures show it, and in front
  // of everything there.
  aegis: { defense: 0.5, hp: Math.round(TOTAL * 0.22), weight: 0.08, order: 4 },
  // Her face, and the upper wings behind it: small, high, and the mark of a good aim.
  head: { defense: 0.1, hp: Math.round(TOTAL * 0.18), weight: 0.24, order: 3 },
  // Her body and her lower wings: where the ball lands once the skirt has gone.
  body: { defense: 0.2, hp: Math.round(TOTAL * 0.26), weight: 0.3, order: 2 },
  // Her dress and legs: the broad band the ball comes up through first — most of the fight.
  skirt: { defense: 0.3, hp: Math.round(TOTAL * 0.34), weight: 0.38, order: 0 },
};

/** The chin and the waist, in figure units below the middle between her eyes. */
const CHIN = 12;
const WAIST = 95;
/**
 * Where her shield lies, in the same units: out to one side of her, from above her shoulder to
 * below her waist. It is the shield and whatever it covers — the wing behind it, the arm under
 * it — for as long as a picture shows it there.
 */
const SHIELD = { fxMin: 36, fyMin: -20, fyMax: 100 } as const;
/**
 * How much further the shield's disc reaches than the disc under it. A ball meets the larger
 * disc first from any side, and still does while a blow has knocked it a little way off its
 * place, so the shield takes the hit and the body behind it does not.
 */
const SHIELD_REACH = 4.6;
/** The pictures that show her shield: from the fourth on it is off her. */
const SHIELD_PICTURES = 3;

/** Every hitbox the cut laid over her, gathered by the region it belongs to. */
function partsOf(): CharacterPart[] {
  const byRegion = new Map<string, DiscAt[]>();
  const add = (region: string, disc: DiscAt): void => {
    const list = byRegion.get(region) ?? [];
    list.push(disc);
    byRegion.set(region, list);
  };
  for (const [, fx, fy, radius, live] of ASTRAEA_DISCS) {
    add(fy < CHIN ? 'head' : fy < WAIST ? 'body' : 'skirt', { fx, fy, radius, live });
    // The shield shares its discs with what it covers rather than owning discs of its own: what
    // is behind it is drawn in every picture, so once it is off her those places are still hers
    // to be struck on — no hole where it hung. Live only where a picture draws it.
    const shown = live.filter((stage) => stage < SHIELD_PICTURES);
    if (shown.length > 0 && fx >= SHIELD.fxMin && fy >= SHIELD.fyMin && fy <= SHIELD.fyMax) {
      add('aegis', { fx, fy, radius: radius + SHIELD_REACH, live: shown });
    }
  }
  return Object.entries(REGION).map(([id, tune]) => ({
    id,
    discs: byRegion.get(id) ?? [],
    ...tune,
  }));
}

export const ASTRAEA: CharacterDef = {
  id: 'astraea',
  name: '黄金之翼·阿斯特蕾亚',
  parts: partsOf(),
  // No core for a shield to guard: a blow anywhere on her counts, and none is turned away
  // unheard. The shield is still a shield — the fight tears it off her when her third phase
  // opens, and says so.
  core: null,
  shield: 'aegis',
  // Six pictures, at the shares of her the fight turns on: the shield is gone from the fourth,
  // which is the picture her third phase opens on, so it comes off her as it leaves the frame.
  stages: { until: [0.8, 0.6, 0.4, 0.3, 0.15] },
  // Her phases fall where her pictures change — 0.6 and 0.4 are picture changes, and her last
  // opens at 0.22, while she is still on her feet in the kneel before the rice ball.
  phases: [0.6, 0.4, 0.22],
  // Figure units are measured off the pictures with her eyes 12.6 apart (`stages.py`: her
  // wings are wide and her face is small, so the unit is finer than the garden's). She stands
  // about as tall as the rest of the picture cast, her wing tips clear of the HUD and her boots
  // well above the field.
  figure: 2.1,
  x: ARENA_W / 2,
  y: 228,
  swayX: 24,
  swayRate: 0.85,
  bobY: 5,
  bobRate: 1.2,
  tilt: 0.012,
  // The quickest hand in the cast — and every chain of hers is followed by a wait that is
  // hers alone, so her rounds read as a fighter's combinations and not a barrage.
  attackCd: [2.0, 1.75, 1.5, 1.25],
  attacks: [
    // ── Her opening: a slashes' fan that weaves as it closes, three lunges one after another,
    // and the shield thrown. ──
    { kind: 'fan', from: ['body'], shots: 4, spread: 0.24, shot: SLASH },
    { kind: 'lanterns', from: ['head', ANY_PART], shots: 3, shot: DASH },
    { kind: 'orb', from: ['aegis'], scatter: 4, shot: AEGIS },
    // ── Her second: the cleave — a column at a time across the width, off her shield arm, and
    // gone from her the moment the shield is; her leap, three beats of light where the paddle
    // stood that burst where they lie; a slash in two waves, the second aimed afresh; and the
    // closing cross that curls back on its course. ──
    { kind: 'sweep', from: ['aegis'], phase: 2, gaps: 2, cd: 1.5, shot: EDGE },
    { kind: 'bloom', from: ['skirt', ANY_PART], phase: 2, windup: 0.65, shot: EDGE },
    {
      kind: 'fan',
      from: ['body', ANY_PART],
      phase: 2,
      shots: 4,
      spread: 0.24,
      waves: 2,
      every: 0.28,
      cd: 2,
      shot: SLASH,
    },
    { kind: 'arc', from: ['skirt', ANY_PART], shot: EDGE },
    // ── Her third opens with the shield coming off her: one ring of shards, thrown the moment
    // the phase comes and never again — from wherever she stands, since the shield itself is
    // gone by then. Then the great sword: the ground where the paddle stands lit one paddle
    // wide for a long breath, then a blade of blue-white light fallen down the lane and planted
    // in it, striking on the beat and taking every ball that crosses it — committed to the
    // ground it was lit over, and met by leaving. Then the spinning slashes, and five lunges in
    // a row, and the wait after. ──
    { kind: 'ring', from: ['aegis', ANY_PART], phase: 3, once: true, cd: 2, shot: SHARD },
    {
      kind: 'plunge',
      from: ['body', ANY_PART],
      phase: 3,
      windup: 1.0,
      cd: 4.5,
      shot: GREAT_SWORD,
      cry: 'skillPlunge',
    },
    { kind: 'spiral', from: ['body', ANY_PART], phase: 3, windup: 0.45, shot: SLASH },
    { kind: 'lanterns', from: ['body', ANY_PART], phase: 3, shots: 5, cd: 2.5, shot: DASH },
    // ── Her last stand opens with everything she has: seven lunges, one after another — and
    // never again, and a long hunger after it. ──
    { kind: 'lanterns', from: ['body', ANY_PART], phase: 4, once: true, shots: 7, cd: 3, shot: DASH },
  ],
  color: 0xffd27a,
  // She pours nothing into the field: a close fighter wins by rhythm, not by walls.
  reforge: null,
};
