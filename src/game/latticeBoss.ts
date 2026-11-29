import { PATTERN_LEVELS, type CharacterAttack } from './bossShots';

/**
 * Which of a lattice boss's attacks is due, as `characterBoss.ts` decides for a character's — and
 * the one rule both go by for what a boss has at all.
 *
 * A boss's table may list everything it will ever throw. What it has *here* follows from the
 * level: each pattern stands on a rung of the ladder (`PATTERN_LEVELS`), and an attack whose time
 * has not come passes by exactly like one held back for a phase. So the ladder is the difficulty
 * curve: the fifth level's boss throws only what is aimed, the tenth meets the fan, the fifteenth
 * what curls and sweeps, and the endless mode's lattice bosses climb the same rungs every fifth
 * level after — and what they throw grows with every rung, because the patterns count from how
 * deep they are (`ShotContext.rank`).
 */

/** The level an attack is kept for: the one its entry names, or — where it names none — the rung its pattern stands on. */
export const attackLevel = (attack: CharacterAttack): number =>
  attack.level ?? PATTERN_LEVELS[attack.kind] ?? 1;

/** Whether a boss fighting on this level has this attack at all. */
export const hasAtLevel = (attack: CharacterAttack, level: number): boolean => level >= attackLevel(attack);

/**
 * What a lattice boss throws on this turn of its clock, or null for its plain shot.
 *
 * Its patterns take one turn in two and the plain aimed shot keeps the turns between, so the
 * rhythm it has always kept — a shot to block between catches — is still there to read, with a
 * pattern every other beat. Among the patterns it has, they go round in the order of its table.
 */
export function latticeAttack(
  wheel: { attackAt: number; phase: number },
  attacks: readonly CharacterAttack[] | undefined,
  level: number,
): CharacterAttack | null {
  // What it has here: come the level for it, and the phase where it is kept for one.
  const open = (attacks ?? []).filter(
    (attack) => hasAtLevel(attack, level) && (attack.phase ?? 1) <= wheel.phase,
  );
  if (open.length === 0) return null;
  if (wheel.attackAt % 2 === 0) return null;
  return open[Math.floor(wheel.attackAt / 2) % open.length] ?? null;
}
