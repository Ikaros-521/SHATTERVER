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
 * throws harder and a beat slower; what is hers alone is that her volley scatters (Artemis, the
 * red blades of her fan and hose that fly straight once thrown), that her launcher breaks open
 * over the field into a
 * swarm that closes (Herakles, the pod and the salvo it scatters into), that her bow goes off
 * where the paddle stops it (Apollo, the violet arrow and the blast that clears about it), and
 * that her last stand is the mobile fortress the pictures show her wings becoming.
 *
 * Her six pictures are her wings wearing out — still, braced, at their fullest, broken, guttering
 * — and furled at the last with the first smile on her face and a watermelon in her arms: no
 * wound anywhere in them, only the comic grammar of the comic she is from, which is what the
 * platform's imagery rules ask of her. Her eyes change as she wakes — green, gold for battle,
 * red in it, green again as she fails — and it is by them the six are hung on one line.
 *
 * Her durability comes from the loop's own curve (`bossDurabilityAt`): one more step than 苏棠
 * at the thirtieth, the same growth every boss after her will stand on.
 */

/** Her pink feather: wing-light thrown as a soft dart that flutters a little on its course. */
const FEATHER = { radius: 7, visual: 'feather', tint: 0xff9ad5 } as const;
/**
 * Artemis: her scatter missile — a slim red blade out of a tall ivory shield, traced off the
 * picture station by station (`render/scene.ts`). It flies straight once thrown: a blade that
 * steers after the paddle only converges onto the one place a paddle blocks for free, so hers
 * scatter instead — a fan and a hose of straight blades, met by reading where they land.
 */
const ARTEMIS = { radius: 8, visual: 'artemis', tint: 0xff9ad5 } as const;
/**
 * Herakles: the pod itself — thrown slow, hung a beat, then dropping fast, and bursting into its
 * scatter of missiles mid-air, the way the launcher's salvo breaks open over the field.
 */
const HERAKLES = {
  ...FEATHER,
  radius: 10,
  visual: 'missile',
  speed: 110,
  accel: 720,
  top: 520,
  hold: 0.55,
} as const;
/**
 * One missile of that salvo: thrown wide, weaving on its course, steering after the paddle for a
 * breath and flying straight from then — the launcher's work, arriving not as one aimed shot but
 * as a swarm that closes.
 */
const MISSILE = { ...FEATHER, radius: 8, visual: 'missile', seek: 0.8, turn: 1.2, sway: 5, swayRate: 3 } as const;

/**
 * The regions of her a ball can strike, with how tough each is and how much of her it is.
 *
 * Three regions, the cut's own (`tools/boss-cut/stages.py`), read by where the ball meets them.
 * A part wears by the blow, not by the damage (`characterBoss.ts`), so `hp` is blows; her weight
 * follows her durability, so the gauge moves evenly however the player aims.
 *
 * Her legs and boots are the band a ball from below lands on first, so they are where most of
 * her stands; her dress and torso come next; her head is small, high, and the mark of a good
 * aim. Where the cut lays discs at either side of her — her wings, where a picture spreads them
 * — they wear the legs' region down as one: the wings go with the wide band, so a ball that
 * clips a feather does not leave her torso drawn but hollow, and a side drawn by some pictures
 * only is never a region the balls would have to finish alone.
 */
/**
 * The protocols strike her too — the laser's lane, the lance, the thunderhead, the blasts and
 * the shards a fight leaves behind (`combat.ts`) — so she asks for more blows than the ball-only
 * curve she stands on. The mark-up sits under the garden's, though: her barrage is the denser
 * (the Artemis fan and hose, the lanes, the spiral), and a paddle that spends its time under it lands
 * fewer blows a second. Rebased with the cast when the knockback cap landed
 * (`characterBoss.ts`, 2026-11-30): her parts no longer walk off the field under fire, and at
 * her first cut the bots' median win fell to sixty-nine seconds. Rebased again on her own
 * pictures: her legs are a narrower mark than the garden's skirt was, and the last stretch of
 * her catches fewer balls — at the cast's mark-up the bots' median ran three minutes and a
 * half. One number for her, set against the gates in `boss-balance.test.ts`.
 */
export const PROTOCOL_BLOWS = 2.2;

const TOTAL = Math.round(bossDurabilityAt(35) * PROTOCOL_BLOWS);

const REGION: Record<string, { defense: number; hp: number; weight: number; order: number }> = {
  // Her head under its ahoge: small, high, and the mark of a good aim.
  head: { defense: 0.1, hp: Math.round(TOTAL * 0.145), weight: 0.145, order: 3 },
  // Her dress and torso: where the ball lands once the legs have gone.
  body: { defense: 0.2, hp: Math.round(TOTAL * 0.17), weight: 0.17, order: 2 },
  // The broad band the ball meets first — her legs and boots, and her wings where a picture
  // spreads them.
  skirt: { defense: 0.3, hp: Math.round(TOTAL * 0.685), weight: 0.685, order: 0 },
};

/** Every hitbox the cut laid over her, gathered by the region it belongs to. */
function partsOf(): CharacterPart[] {
  const byRegion = new Map<string, DiscAt[]>();
  for (const [cut, fx, fy, radius, live] of IKAROS_DISCS) {
    // The cut's side zones are her wings, and hang beside her shoulders: they wear the broad
    // band down as one.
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
  // Six pictures, each giving way at a share of how much of her is standing: still, braced, at
  // their fullest, broken, guttering, and furled — the last standing while nothing of her is.
  // The thresholds are the phases': her second opens as the wings reach their full span, her
  // third as they break, her last stand just after they gutter, and the smile with the
  // watermelon is only the final eighth of her.
  stages: { until: [0.8, 0.6, 0.4, 0.25, 0.12] },
  // Her phases fall where her pictures change — 0.6 and 0.4 are picture changes, and her last
  // opens at 0.22, a shade after her wings gutter, so her last stand plays while she is still
  // on her feet and before the smile.
  phases: [0.6, 0.4, 0.22],
  // Figure units are measured off the pictures at one scale for all six: her eyes fall 33
  // drawing pixels apart in every one of them, and are set 20 units apart (`stages.py --eyes`,
  // the middle between them given for each picture — a bowed head's eyes sit closer together
  // on the page than a level one's, and her body is not drawn any smaller for it). A
  // full-length drawing like 苏棠, hung where the garden is: her ahoge clear of the HUD, her
  // boots fading out above the field.
  figure: 1.58,
  x: ARENA_W / 2,
  y: 211,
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
    // and the pod that hangs a beat before it drops and bursts into its missiles mid-air.
    { kind: 'volley', from: ['head'], shots: 2, shot: FEATHER },
    { kind: 'rain', from: ['body'], shots: 6, shot: FEATHER },
    { kind: 'orb', from: ['skirt', 'body'], scatter: 5, shot: HERAKLES },
    // Artemis, from her second phase: the scatter fan — four blades fanned about the paddle's
    // line, straight once thrown, so the seam between them is what a paddle has to hold.
    { kind: 'fan', from: ['head', ANY_PART], phase: 2, shots: 4, spread: 0.2, shot: ARTEMIS },
    { kind: 'volley', from: ['head'], shots: 2, shot: FEATHER },
    // The crescent her wings throw: a fan that curls back on its course into a cross —
    // fifteenth-level stuff, hers by the ladder the moment she stands.
    { kind: 'arc', from: ['skirt', ANY_PART], shot: FEATHER },
    // The Artemis curtain: a column at a time across the whole width, with two beats of rest.
    { kind: 'sweep', from: ['body', ANY_PART], phase: 2, gaps: 2, shot: FEATHER },
    // Apollo, from her second phase: the black bow drawn in the open, one violet arrow at the
    // paddle. The paddle that stops it blows it apart — and the blast takes every shot of hers
    // nearby with it — so her sharpest shot is the one worth standing under. Let past, it costs
    // a shield and nothing more; the pattern carries its own shot (`bossShots.ts`).
    { kind: 'arrow', from: ['body', ANY_PART], phase: 2, cd: 7.0, cry: 'skillApollo' },
    // Her third opens with the Aegis pulse — one ring, eight feathers laid all round her, of
    // which what comes down lands under her — thrown the moment the phase comes and never
    // again: a ring in every round was a fight the paddle never got a blow in edgewise (its
    // median ran four minutes in the bots' hands; once, under two). After it, her third is the
    // lanes of light told of where they will fall — the move that is met by leaving — the
    // Herakles salvo, three fans of missiles thrown one after another that each steer after the
    // paddle for a breath, and the three-armed spiral.
    { kind: 'ring', from: ['body', ANY_PART], phase: 3, once: true, cd: 1.5, shot: FEATHER },
    { kind: 'laser', from: ['body', ANY_PART], phase: 3, shots: 2, cd: 3.5, windup: 0.7 },
    {
      kind: 'fan',
      from: ['body', ANY_PART],
      phase: 3,
      shots: 3,
      spread: 0.22,
      waves: 3,
      every: 0.42,
      cd: 3.2,
      shot: MISSILE,
    },
    { kind: 'spiral', from: ['body', ANY_PART], phase: 3, windup: 0.45, shot: FEATHER },
    // Her last stand opens with the Uranus System: three rings in a row, one pulse after
    // another, and never again. Then the Artemis hose follows on a short breath — a chain of
    // blades, each aimed anew as it leaves — and the fight is all storm from there.
    {
      kind: 'ring',
      from: ['body', ANY_PART],
      phase: 4,
      once: true,
      waves: 3,
      every: 0.55,
      cd: 2.5,
      shot: FEATHER,
      cry: 'skillUranus',
    },
    { kind: 'stream', from: ['body', ANY_PART], phase: 4, waves: 7, shot: ARTEMIS },
  ],
  color: 0xff9ad5,
  reforge: { every: 12, late: 8, row: 18, count: 4 },
  // Aegis, her ward: a dome of joined hexagon panels in pale cyan she raises beside her own
  // arsenal. While it holds, a blow against her breaks one of its six faces instead of hurting
  // her — the player can spend it fast by landing blows, or wait the seven seconds out. She goes
  // on throwing either way: the ward guards, it does not stall. Its first second and a half is
  // the weave forming (`WARD_FORMING`): blows then cost no face.
  ward: { first: 9, every: 14, dur: 7, faces: 6, cry: 'skillWard' },
};
