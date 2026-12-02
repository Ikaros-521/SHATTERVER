/**
 * The title screen's attract mode: the bot-driven run that plays behind the menu.
 *
 * Shared by the DOM app (`App.createDemo`) and the WeChat shell, so both titles show the same
 * kind of show — a random handful of the louder upgrades at level 1–2, started a few sectors in
 * so the wall is full from the first second. Pure data plus one builder: the session itself is
 * made by the caller, in whichever mode it owns the renderer.
 */

import { RNG } from '../core/rng';
import type { Starter } from './starters';

/** Upgrades that make the title-screen demo spectacular. The attract mode draws its build from these. */
export const DEMO_POOL = [
  'multiball',
  'split',
  'explosive',
  'fire',
  'shock',
  'frost',
  'void',
  'laser',
  'orbital',
  'homing',
  'mirror',
  'shatter',
  'solar',
  'meltdown',
  'chainreaction',
  'pierce',
  'crit',
  'timestop',
  'recursion',
  // The newer, louder cards, so capsules and their resonance are part of the show.
  'thunderhead',
  'prism',
  'plague',
  'wildfire',
  'afterglow',
  'twinresonance',
  'resonator',
  'adrenaline',
];

/** The sectors a demo may open on: deep enough for a full wall, shallow enough to survive a while. */
export const DEMO_LEVELS = [3, 4, 6, 7, 8, 9, 11, 12, 13, 14];

/** The demo's build: 9–13 of the pool at level 1–2, under the empty `demo` starter. */
export function demoStarter(rng: RNG): Starter {
  const grants: Record<string, number> = {};
  for (const id of rng.shuffle([...DEMO_POOL]).slice(0, rng.int(9, 13))) grants[id] = rng.int(1, 2);
  return { id: 'demo', name: '', en: '', desc: '', color: 0, grants, crystals: 0 };
}

/** A level to open the demo on. */
export const demoLevel = (rng: RNG): number => rng.pick(DEMO_LEVELS);
