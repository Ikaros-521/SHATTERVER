import { bossScale, DANGER_Y, ENDLESS_WAVES, GRID, hpUnit } from '../config';
import { mixHex } from '../../core/math';
import type { RNG } from '../../core/rng';
import { ERASER_COLOR, type BossRole, type BrickType } from '../entities';
import { difficultyOf, type Difficulty } from '../difficulty';
import { BOSSES, CHAPTERS, MODIFIERS, type BossDef, type ModifierDef } from './definitions';
import * as P from './patterns';
import type { Cell } from './patterns';

export const BOSS_EVERY = 5;
export const CAMPAIGN_LENGTH = BOSS_EVERY * CHAPTERS.length;

/**
 * How many boss levels deep a level is — what a boss's patterns grow by (`bossShots.ts`): 0 on
 * the fifth level, the first with a boss, and one more every fifth level after, campaign or
 * endless alike.
 */
export const bossRank = (level: number): number => Math.max(0, Math.floor(level / BOSS_EVERY) - 1);

export interface LevelCell {
  col: number;
  row: number;
  type: BrickType;
  role: BossRole | null;
  color: number;
}

/** Everything the simulation needs to instantiate one level. Built deterministically from a seed. */
export interface LevelPlan {
  index: number;
  /** 0-based index into CHAPTERS. */
  chapter: number;
  /** e.g. "1-3" */
  code: string;
  name: string;
  modifier: ModifierDef | null;
  boss: BossDef | null;
  /** Hit points of a plain brick; other types scale from it. */
  hpUnit: number;
  cells: LevelCell[];
  /** Steady descent speed of the brick field in world units per second. 0 on boss levels. */
  descent: number;
  /** Seconds of calm before the field starts accelerating. */
  parTime: number;
  speedMult: number;
  damageMult: number;
  /** Multiplier applied to every boss part's HP. Only meaningful when `boss` is set. */
  bossScale: number;
  /**
   * 1-based wave of this level inside its sector, and how many the sector has. Both 1 on the
   * campaign, on bosses, and wherever a level is a sector of its own.
   */
  wave: number;
  waves: number;
}

type Recipe = (rng: RNG) => Cell[];

/** Hand-picked shapes for the campaign. Boss levels (every fifth) are not listed. */
const CAMPAIGN: Record<number, Recipe> = {
  1: () => P.checker(5),
  2: () => P.checker(5),
  3: () => P.pyramid(6),
  4: () => [...P.diagonals(5), ...P.offsetCells(P.solid(1), 0, 6)],
  6: () => P.diamond(9),
  7: () => [...P.sprite('invader'), ...P.offsetCells(P.solid(2), 0, 9)],
  8: () => P.wave(4),
  9: () => P.cross(9),
  11: () => [...P.sprite('skull'), ...P.offsetCells(P.checker(2), 0, 9)],
  12: () => [...P.sprite('heart'), ...P.offsetCells(P.solid(2), 0, 8)],
  13: () => [...P.funnel(7), ...P.offsetCells(P.frame(3), 0, 9)],
  14: () => [...P.sprite('ship'), ...P.offsetCells(P.stripes(3), 0, 9)],
  16: () => [...P.sprite('bot'), ...P.offsetCells(P.checker(3), 0, 8)],
  17: () => [...P.wave(6), ...P.offsetCells(P.solid(2), 0, 8)],
  18: () => [...P.sprite('skull'), ...P.offsetCells(P.frame(4), 0, 8)],
  19: () => [...P.diagonals(8), ...P.offsetCells(P.checker(2), 0, 10)],
  21: () => [...P.diagonals(6), ...P.offsetCells(P.solid(2), 0, 8)],
  22: () => [...P.sprite('bot'), ...P.offsetCells(P.wave(5), 0, 9)],
  23: () => [...P.funnel(8), ...P.offsetCells(P.frame(4), 0, 8)],
  24: () => [...P.sprite('ship'), ...P.offsetCells(P.stripes(4), 0, 9)],
  26: () => [...P.sprite('bot'), ...P.offsetCells(P.diagonals(6), 0, 8)],
  27: () => [...P.funnel(8), ...P.offsetCells(P.checker(3), 0, 9)],
  28: () => [...P.wave(6), ...P.offsetCells(P.frame(4), 0, 9)],
  29: () => [...P.sprite('skull'), ...P.offsetCells(P.stripes(4), 0, 10)],
  // The starfall field's walls are single shapes, and narrow at the foot where they can be: the
  // road to the seventh boss is the longest in the campaign, and the sixth chapter's stacked
  // walls were already the wall most builds broke on. The cloud course keeps to the same rule.
  31: () => P.diamond(9),
  32: () => P.wave(6),
  33: () => P.cross(9),
  34: () => P.diamond(7),
  36: () => P.diamond(7),
  37: () => P.cross(9),
  38: () => P.wave(5),
  39: () => P.pyramid(6),
  // The sky gate's last stair keeps to it too: four light walls before the gate itself.
  41: () => P.checker(4),
  42: () => P.wave(6),
  43: () => P.cross(9),
  44: () => P.diamond(7),
  // The deep black sea's stair is the lightest of the campaign: five sectors deeper than the
  // gate, the bricks are twice the gate's toughness, and the drafts that arrive here are the
  // ones the funnel left — so the last stair is walked on single, light walls, or not at all.
  46: () => P.checker(4),
  47: () => P.wave(4),
  48: () => P.pyramid(6),
  49: () => P.diamond(6),
  // The clockwork tower's stair is the deep sea's own: five sectors deeper again, the bricks
  // heavier again, and the drafts no richer — single, light walls the whole way, so that what
  // reaches her is a build, not a survivor.
  51: () => P.checker(3),
  52: () => P.wave(3),
  53: () => P.pyramid(4),
  54: () => P.diamond(4),
};

/** Building blocks for the endless mode, where layouts are stacked at random. */
const SHAPES: Recipe[] = [
  () => P.solid(3),
  () => P.solid(4),
  () => P.checker(6),
  () => P.pyramid(6),
  () => P.funnel(6),
  () => P.diamond(7),
  () => P.diagonals(6),
  () => P.cross(9),
  () => P.frame(4),
  () => P.wave(4),
  () => P.sprite('invader'),
  () => P.sprite('skull'),
  () => P.sprite('heart'),
  () => P.sprite('ship'),
  () => P.sprite('bot'),
];

const SPECIAL_COLORS: Record<string, number> = {
  gold: 0xffc93c,
  explosive: 0xff6b1a,
  elite: 0xff2d6f,
  turret: 0xc8ff3d,
  eraser: ERASER_COLOR,
  // Mechanism bricks (「机关砖」): verdigris brass, violet, jade and orchid — each a family the
  // player learns to read at a glance, none colliding with the loot / hazard families above.
  clockwork: 0x66d9c2,
  portal: 0x8f7bff,
  generator: 0x4dd8a8,
  splitter: 0xd95cff,
};

const at = <T>(items: readonly T[], index: number): T =>
  items[((index % items.length) + items.length) % items.length] as T;

/**
 * Which lap of the lattice roster a deep boss level stands on. Past the campaign the boss levels
 * alternate — hers, then the lattice's — so the lattice's own rungs step two levels at a time;
 * counting rungs (not levels) is what keeps every boss of a roster larger than that stride in
 * the cycle. The plan reads this on her rungs too (she takes the fight there), so it is defined
 * for every level past the campaign and simply pairs each character rung with the lattice rung
 * before it.
 */
export function endlessBossOrdinal(level: number): number {
  return Math.floor((level / BOSS_EVERY - 1 - CAMPAIGN_LENGTH / BOSS_EVERY) / 2);
}

export function chapterOf(level: number): number {
  return Math.floor((level - 1) / BOSS_EVERY) % CHAPTERS.length;
}

/** 0 during the campaign, then 1, 2, … each time the endless mode wraps around. */
export function cycleOf(level: number): number {
  return Math.floor((level - 1) / CAMPAIGN_LENGTH);
}

export function isBossLevel(level: number): boolean {
  return level % BOSS_EVERY === 0;
}

/**
 * How many waves the sector `level` belongs to is fought in. The campaign and every boss are a
 * single wave (a boss fight already runs in phases of its own); past the campaign the endless
 * mode pairs its ordinary levels into two-wave sectors, see `ENDLESS_WAVES`.
 */
export function wavesInLevel(level: number): number {
  return level > CAMPAIGN_LENGTH && !isBossLevel(level) ? ENDLESS_WAVES : 1;
}

/** 1-based wave of `level` inside its sector. 1 wherever sectors are a single wave. */
export function waveOf(level: number): number {
  return (((level - 1) % BOSS_EVERY) % wavesInLevel(level)) + 1;
}

/** First level of the sector `level` belongs to: itself, or the wave before it. */
export function sectorStart(level: number): number {
  return level - (waveOf(level) - 1);
}

/**
 * How much of a tier's pressure applies at a given level: a fresh build with a handful of picks
 * should breathe, while a maxed one meets the tier at full strength from sector 9 on.
 */
export function difficultyRamp(level: number): number {
  return Math.min(1, 0.3 + (level - 1) / 16);
}

/** Deepest lattice row that still leaves breathing room above the danger line. */
export const SAFE_MAX_ROW = Math.floor((DANGER_Y - 200 - GRID.y0 - GRID.brickH / 2) / GRID.pitchY);

function compose(level: number, rng: RNG): Cell[] {
  const recipe = CAMPAIGN[level];
  if (recipe) return recipe(rng);
  // Endless: stack two random shapes with a gap between them. The stack's floor is held at the
  // safe depth — where the gap would push the second shape past it, the shape is lifted instead
  // and its cells that would land on the first are dropped, so the pair never crowds the danger
  // line's breathing room the way a capped `extraRows` stack never does.
  const first = rng.pick(SHAPES)(rng);
  const second = rng.pick(SHAPES)(rng);
  const offset = Math.max(0, Math.min(P.maxRow(first) + 2, SAFE_MAX_ROW - P.maxRow(second)));
  const cells = [...first];
  const taken = new Set(first.map((cell) => cell.col * 100 + cell.row));
  for (const cell of P.offsetCells(second, 0, offset)) {
    const key = cell.col * 100 + cell.row;
    if (taken.has(key)) continue;
    taken.add(key);
    cells.push(cell);
  }
  return cells;
}

/**
 * Turns a shape into real bricks: elites and turrets are placed first (guaranteed counts), then
 * the mechanism bricks (「机关砖」), then gold, then everything else is rolled for armour and
 * explosives. Mechanism bricks sit before gold for the same reason erasers do: economy bricks
 * stay economy. The swarm's pour passes `mechanisms = false` — its walls stay pour-shaped.
 */
function decorate(
  cells: Cell[],
  level: number,
  chapter: number,
  rng: RNG,
  modifier: ModifierDef | null,
  eraserChance = 0,
  mechanisms = true,
): LevelCell[] {
  const palette = CHAPTERS[chapter]?.bricks ?? CHAPTERS[0].bricks;
  const out: LevelCell[] = rng.shuffle([...cells]).map((c) => ({
    ...c,
    type: 'normal' as BrickType,
    role: null,
    color: at(palette, c.row),
  }));

  let cursor = 0;
  const take = (): LevelCell | null => {
    while (cursor < out.length && out[cursor]?.type !== 'normal') cursor++;
    return out[cursor++] ?? null;
  };
  const place = (type: BrickType, count: number): void => {
    for (let i = 0; i < count; i++) {
      const cell = take();
      if (!cell) return;
      cell.type = type;
      cell.color = SPECIAL_COLORS[type] ?? cell.color;
    }
  };

  place('elite', Math.min(4, level >= 6 ? 1 + Math.floor((level - 6) / 4) : 0));
  place(
    'turret',
    modifier?.id === 'flak' ? 5 : chapter >= 1 ? Math.min(3, 1 + Math.floor((level - 6) / 5)) : 0,
  );
  // Erasers feed on plain bricks before gold gets its share, so economy bricks stay economy.
  if (eraserChance > 0) {
    place('eraser', Math.max(1, Math.round(out.length * eraserChance)));
  }
  // Mechanism bricks, on the same rung ladder as elites and turrets: a rung every few levels,
  // capped so a deep wall never turns into a gadget fair. Portals pair up with their twin at
  // least three columns away, so riding one actually carries the ball somewhere.
  if (mechanisms) {
    // Mechanism bricks ride every wall from the first level on — the clockwork leads, the full
    // set has arrived by level 10, and counts ramp with depth. Density stays the pacing dial:
    // the bot pace gates read it, and the player's own read is "deeper, busier".
    place('clockwork', Math.min(3, 1 + Math.floor((level - 1) / 6)));
    const pairs = level >= 40 ? 3 : level >= 24 ? 2 : level >= 6 ? 1 : 0;
    for (let pair = 0; pair < pairs; pair++) {
      const a = take();
      if (!a) break;
      a.type = 'portal';
      a.color = SPECIAL_COLORS.portal as number;
      let twin: LevelCell | null = null;
      for (let j = cursor; j < out.length; j++) {
        const cell = out[j]!;
        if (cell.type === 'normal' && Math.abs(cell.col - a.col) >= 3) {
          twin = cell;
          cursor = j + 1;
          break;
        }
      }
      if (!twin) {
        // No distant cell left: the portal stays a plain brick rather than a pointless pair.
        a.type = 'normal';
        a.color = at(palette, a.row);
        break;
      }
      twin.type = 'portal';
      twin.color = SPECIAL_COLORS.portal as number;
    }
    // The generator only matters next to neighbours: scan past lonely cells the way the portal
    // twin scan does, so its orthogonal aura always has someone to shield.
    const generators = level >= 20 ? 2 : level >= 8 ? 1 : 0;
    for (let i = 0; i < generators; i++) {
      let chosen: LevelCell | null = null;
      for (let j = cursor; j < out.length; j++) {
        const cell = out[j]!;
        if (cell.type !== 'normal') continue;
        const hasNeighbour = out.some(
          (other) => other !== cell && Math.abs(other.col - cell.col) + Math.abs(other.row - cell.row) <= 1,
        );
        if (hasNeighbour) {
          chosen = cell;
          cursor = j + 1;
          break;
        }
      }
      if (!chosen) break;
      chosen.type = 'generator';
      chosen.color = SPECIAL_COLORS.generator as number;
    }
    place('splitter', Math.min(2, level >= 10 ? 1 + Math.floor((level - 10) / 10) : 0));
  }
  place('gold', modifier?.id === 'gold' ? Math.round(out.length * 0.18) : 2 + Math.floor(level / 3));

  const armoredChance = Math.min(0.2, 0.03 + 0.012 * level);
  const toughChance = Math.min(0.5, 0.12 + 0.02 * level);
  for (const cell of out) {
    if (cell.type !== 'normal') continue;
    const roll = rng.next();
    if (level >= 4 && roll < armoredChance) {
      cell.type = 'armored';
      cell.color = mixHex(cell.color, 0xdfe8ff, 0.55);
    } else if (level >= 2 && roll < toughChance) {
      cell.type = 'tough';
    } else if (roll > 0.94) {
      cell.type = 'explosive';
      cell.color = SPECIAL_COLORS.explosive as number;
    }
  }
  return out;
}

function bossCells(boss: BossDef): LevelCell[] {
  const cells: LevelCell[] = [];
  boss.rows.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch !== '#' && ch !== '@' && ch !== 't') continue;
      const role: BossRole = ch === '@' ? 'core' : ch === 't' ? 'turret' : 'armor';
      cells.push({
        col: c,
        row: r + 1,
        type: 'normal',
        role,
        color:
          role === 'core'
            ? boss.coreColor
            : role === 'turret'
              ? mixHex(boss.color, 0xffffff, 0.55)
              : boss.color,
      });
    }
  });
  return cells;
}

/**
 * Builds the plan for a 1-based level index. Same (level, rng state) → same level; the chosen
 * difficulty only ever scales what comes out, so a seed's geography stays reproducible.
 *
 * Every level is one wave. Which wave — and which sector, on the endless mode's two-wave ones —
 * follows from the index alone (`waveOf`), never from how the run got here.
 */
export function buildLevel(
  index: number,
  rng: RNG,
  difficulty: Difficulty = difficultyOf('standard'),
): LevelPlan {
  const level = Math.max(1, Math.floor(index));
  const chapter = chapterOf(level);
  const cycle = cycleOf(level);
  const waves = wavesInLevel(level);
  // The campaign's slots run the roster in order; past it the lattice counts its own rungs, so
  // the alternating rhythm cannot swallow half the roster.
  const boss = isBossLevel(level)
    ? level <= CAMPAIGN_LENGTH
      ? at(BOSSES, level / BOSS_EVERY - 1)
      : at(BOSSES, endlessBossOrdinal(level))
    : null;
  const modifier = !boss && level >= 3 && rng.chance(0.45) ? rng.pick(MODIFIERS) : null;
  const rush = modifier?.id === 'rush';
  const info = CHAPTERS[chapter] ?? CHAPTERS[0];

  // Difficulty pressure ramps in over the first third of the campaign; see `difficultyRamp`.
  const ramp = difficultyRamp(level);
  const eraserChance = boss ? 0 : difficulty.eraserChance * Math.min(1, level / 6);
  // The name draw comes before compose on purpose: it keeps this file's rng consumption in the
  // original order, so standard-tier plans stay byte-identical to the pre-difficulty ones.
  const name = boss ? boss.name : (rng.pick(info.places) ?? info.name);
  const cells = compose(level, rng);
  // Extra rows sit above the pattern, pushing it down — but never past the danger line's
  // breathing room, which deep endless stacks can already approach on their own.
  const extraRows = boss
    ? 0
    : Math.max(0, Math.min(Math.round(difficulty.extraRows * ramp), SAFE_MAX_ROW - P.maxRow(cells)));
  const stacked = extraRows > 0 ? [...topRows(extraRows, rng), ...P.offsetCells(cells, 0, extraRows)] : cells;
  // Where the sector sits in its chapter. In the endless mode a pair of ordinary levels shares
  // one slot, so a chapter reads `4-1 · 4-2 · 4-3` — two waves, two waves, boss — instead of
  // counting levels.
  const slot = (level - 1) % BOSS_EVERY;
  const perChapter = level > CAMPAIGN_LENGTH ? ENDLESS_WAVES : 1;

  return {
    index: level,
    chapter,
    code: `${chapter + 1 + cycle * CHAPTERS.length}-${Math.floor(slot / perChapter) + 1}`,
    name,
    modifier,
    boss,
    hpUnit: Math.round(hpUnit(level) * (1 + cycle * 1.8) * (1 + (difficulty.hpMult - 1) * ramp)),
    cells: boss ? bossCells(boss) : decorate(stacked, level, chapter, rng, modifier, eraserChance),
    descent: boss ? 0 : (5 + level * 1.1) * (rush ? 1.5 : 1) * (1 + (difficulty.descentMult - 1) * ramp),
    parTime: Math.min(50, 26 + level),
    speedMult: rush ? 1.25 : 1,
    damageMult: rush ? 1.25 : 1,
    bossScale: bossScale(level) * (1 + (difficulty.hpMult - 1) * ramp),
    wave: waveOf(level),
    waves,
  };
}

/**
 * One wave of swarm-mode bricks, built from the level's own recipe: the same compose/decorate
 * pipeline a level's opening wall goes through, so patterns, elites, turrets, gold and the
 * mechanism bricks all keep their spread. Pure over (level, rng state) — the same wave number
 * with the same seed draws the same wall, which is what the resume contract needs. The wave's
 * mechanism bricks are wired by the world once they land (`wireWaveBricks`).
 */
export function buildWaveCells(
  level: number,
  rng: RNG,
  difficulty: Difficulty = difficultyOf('standard'),
): LevelCell[] {
  const chapter = chapterOf(level);
  const cells = compose(level, rng);
  const eraserChance = difficulty.eraserChance * Math.min(1, level / 6);
  return decorate(cells, level, chapter, rng, null, eraserChance);
}

/** Sparse filler rows above the pattern: dense enough to matter, loose enough to stay readable. */
function topRows(count: number, rng: RNG): Cell[] {
  const cells: Cell[] = [];
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < 12; col++) {
      if (rng.chance(0.62)) cells.push({ col, row });
    }
  }
  return cells;
}
