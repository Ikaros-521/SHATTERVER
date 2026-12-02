
/**
 * `Object.prototype.hasOwnProperty.call`, under a short name. `Object.hasOwn` is ES2022 and
 * absent on older WeChat runtime devices; `in` would answer for `Object.prototype` members.
 */
const hasOwn = (obj: object, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key);

/**
 * Difficulty tiers, chosen before a run starts.
 *
 * The roguelite build curve outruns the level curve quickly — a stacked build wins without
 * moving. Each tier turns a different set of screws so "stronger" never means "free":
 * faster descent, more bricks, thinner paddle, slower balls, denser bullet fire, bricks that
 * eat balls, and (at the top) a periodic purge of surplus balls. Higher tiers pay out a score
 * multiplier, so the local leaderboard is climbed by climbing the tiers.
 */

export type DifficultyId = 'standard' | 'advanced' | 'hard' | 'nightmare' | 'abyss';

export interface Difficulty {
  id: DifficultyId;
  name: string;
  en: string;
  color: number;
  /** Every point of score is multiplied by this. */
  scoreMult: number;
  /** Brick-field descent speed multiplier (boss levels have no descent). */
  descentMult: number;
  /** Brick and boss hit-point multiplier. */
  hpMult: number;
  /** Rows of extra bricks stacked above the level's pattern. Never on boss levels. */
  extraRows: number;
  /** Paddle width multiplier. */
  paddleMult: number;
  /** Ball speed multiplier. */
  ballSpeedMult: number;
  /** Turret and boss fire-rate multiplier. */
  bulletMult: number;
  /** Fraction of plain bricks replaced with ball-eating eraser bricks. */
  eraserChance: number;
  /** Seconds between purges that void one surplus ball; 0 disables the purge. */
  purgePeriod: number;
  /** Bullet points shown on the selector and the run-start banner. */
  detail: string[];
}

export const DIFFICULTIES: readonly Difficulty[] = [
  {
    id: 'standard',
    name: '标准',
    en: 'STANDARD',
    color: 0x7dffe0,
    scoreMult: 1,
    descentMult: 1,
    hpMult: 1,
    extraRows: 0,
    paddleMult: 1,
    ballSpeedMult: 1,
    bulletMult: 1,
    eraserChance: 0,
    purgePeriod: 0,
    detail: ['关卡与原版一致'],
  },
  {
    id: 'advanced',
    name: '进阶',
    en: 'ADVANCED',
    color: 0x9ff3ff,
    scoreMult: 1.5,
    descentMult: 1.2,
    hpMult: 1.15,
    extraRows: 1,
    paddleMult: 1,
    ballSpeedMult: 1,
    bulletMult: 1,
    eraserChance: 0,
    purgePeriod: 0,
    detail: ['砖块耐久 +15%', '下沉速度 +20%', '额外 1 行砖'],
  },
  {
    id: 'hard',
    name: '困难',
    en: 'HARD',
    color: 0xffd24a,
    scoreMult: 2.2,
    descentMult: 1.25,
    hpMult: 1.22,
    extraRows: 2,
    paddleMult: 0.95,
    ballSpeedMult: 1,
    bulletMult: 1.1,
    eraserChance: 0.04,
    purgePeriod: 0,
    detail: ['砖块耐久 +22%', '下沉速度 +25%', '额外 2 行砖', '挡板 −5%', '弹幕 +10%', '4% 湮灭砖'],
  },
  {
    id: 'nightmare',
    name: '噩梦',
    en: 'NIGHTMARE',
    color: 0xff5c8a,
    scoreMult: 3,
    descentMult: 1.45,
    // One step softer than its first tuning: with 60 cards in the pool every deep draft is a
    // few per cent thinner, and this tier's gate (two seeds in eight reaching depth twenty)
    // is where that is paid back (`tests/balance.test.ts`).
    hpMult: 1.3,
    extraRows: 3,
    paddleMult: 0.9,
    ballSpeedMult: 0.96,
    bulletMult: 1.1,
    eraserChance: 0.07,
    purgePeriod: 0,
    detail: [
      '砖块耐久 +30%',
      '下沉速度 +45%',
      '额外 3 行砖',
      '挡板 −10%',
      '球速 −4%',
      '弹幕 +10%',
      '7% 湮灭砖',
    ],
  },
  {
    id: 'abyss',
    name: '深渊',
    en: 'ABYSS',
    color: 0xff2fb0,
    scoreMult: 4,
    // Read on 2026-12-01 with the bot that parks under the wall's lowest row while idle
    // (`bot.ts`): at 1.75/1.6 no seed of thirty-six cleared the road — the wall's pressure
    // always outran the chew, and every death was a breach. 1.6/1.5 leaves the tier brutal
    // but open: two seeds in thirty-six clear it outright, the median run still dies around
    // depth eleven, and the gate lives in `tests/balance.test.ts`.
    descentMult: 1.6,
    hpMult: 1.5,
    extraRows: 4,
    paddleMult: 0.85,
    ballSpeedMult: 0.92,
    bulletMult: 1.4,
    eraserChance: 0.1,
    purgePeriod: 16,
    detail: [
      '砖块耐久 +50%',
      '下沉速度 +60%',
      '额外 4 行砖',
      '挡板 −15%',
      '球速 −8%',
      '弹幕 +40%',
      '10% 湮灭砖',
      '每 16 秒抹除一个多余的球',
    ],
  },
];

export const DIFFICULTY_MAP: Record<DifficultyId, Difficulty> = Object.fromEntries(
  DIFFICULTIES.map((d) => [d.id, d]),
) as Record<DifficultyId, Difficulty>;

export const DEFAULT_DIFFICULTY: DifficultyId = 'standard';

export function isDifficultyId(value: unknown): value is DifficultyId {
  // `hasOwn` keeps `Object.prototype` members (`'toString'` in a hand-edited save) from
  // passing and handing a function back as a difficulty.
  return typeof value === 'string' && hasOwn(DIFFICULTY_MAP, value);
}

export function difficultyOf(id: unknown): Difficulty {
  return isDifficultyId(id) ? DIFFICULTY_MAP[id] : DIFFICULTY_MAP[DEFAULT_DIFFICULTY];
}
