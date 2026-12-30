import type { SwarmVariant } from './run';
import type { Rarity } from './upgrades/types';

/**
 * Tuning constants. The simulation runs in a fixed logical space ("world units"); the renderer
 * scales that space uniformly to whatever window it is given.
 */
export const ARENA_W = 720;
export const ARENA_H = 960;
export const WALL = 6;

/**
 * The three walls a shot is kept inside of, as `bulletFlight.ts` takes them: both sides and the
 * ceiling. One object for the world, the bot's lookahead and the landing marks, so none of them
 * can hold a wall somewhere the others do not.
 */
export const ARENA_WALLS = { left: WALL, right: ARENA_W - WALL, top: WALL };

/** Brick lattice. 12 columns fit inside the walls with a symmetric margin. */
export const GRID = {
  cols: 12,
  x0: 8,
  y0: 70,
  pitchX: 59,
  pitchY: 30,
  brickW: 55,
  brickH: 26,
} as const;

export const PADDLE_Y = ARENA_H - 70;
export const PADDLE_H = 16;
export const PADDLE_W = 124;

/** Bricks that sink past this line breach the shield and cost a life. */
export const DANGER_Y = ARENA_H - 200;

export const BALL_RADIUS = 8;
export const BALL_SPEED = 700;
/**
 * Anti-stall. A ball that has not touched a brick for a while is nudged off a purely vertical
 * path: first when the paddle returns it, then continuously in flight. The ball never wastes the player's time.
 */
export const BALL_DRY_NUDGE = 2.5;
export const BALL_ANTI_STALL = 4;

/** How far (radians) a paddle-edge hit deflects the return angle from vertical. */
export const PADDLE_BOUNCE_SPREAD = 1.05;

/** Ceilings for how far buffs can stretch the paddle and swell the ball, on top of a maxed build. */
export const MAX_PADDLE_HALF = 290;
export const MAX_BALL_RADIUS = 34;

/** Catch offset from the paddle's centre (fraction of its half-width) that still counts as perfect. */
export const PERFECT_WINDOW = 0.16;
export const PERFECT_ENERGY = 7;
export const CATCH_ENERGY = 2.5;

/**
 * Temporary buffs (「增益胶囊」). A level's first capsule is due a few seconds in, so every level
 * has one; after that they settle into a slower rhythm. "Due" means the next brick shattered
 * drops it — a capsule has to come from somewhere.
 */
export const BUFF_FIRST_MIN = 3.5;
export const BUFF_FIRST_MAX = 6;
export const BUFF_INTERVAL_MIN = 13;
export const BUFF_INTERVAL_MAX = 19;
/** Terminal fall speed of a power-up capsule: fast enough to matter, slow enough to chase. */
export const CAPSULE_FALL_SPEED = 520;

/** 「球体分裂」: each ball in flight forks into two twins, splayed by this angle either side. */
export const SPLIT_ANGLE = 0.38;
export const SPLIT_CLONE_MULT = 0.7;
export const SPLIT_CLONE_RADIUS = 0.85;
/** Twins on the field at once, whatever the ball list could still hold. */
export const MAX_CLONES = 48;

/** 「弹幕屏障」: the line under the paddle where bullets are swallowed. */
export const AEGIS_Y = PADDLE_Y + PADDLE_H / 2 + 10;

// ── Mechanism bricks (「机关砖」) ──

/** 「发条砖」: base sway amplitude in world units and base angular speed (rad/s, ~3 s per lap). */
export const CLOCKWORK_AMP = 26;
export const CLOCKWORK_OMEGA = 2.1;
/** Sway speed and range climb with level: +3%/level up to ×2.2 fast, +1.5%/level up to ×1.6 wide. */
export const CLOCKWORK_SPEED_PER_LEVEL = 0.03;
export const CLOCKWORK_SPEED_MAX = 1.2;
export const CLOCKWORK_AMP_PER_LEVEL = 0.015;
export const CLOCKWORK_AMP_MAX = 0.6;

/**
 * The sway a clockwork brick of `level` runs at. Level 1 keeps the base rhythm (the tutorial
 * wall never speeds up); deeper walls swing faster and wider, so a brick a ball used to catch
 * up with starts outrunning the return trip.
 */
export function clockworkSway(level: number): { omega: number; amp: number } {
  const depth = Math.max(0, level - 1);
  return {
    omega: CLOCKWORK_OMEGA * (1 + Math.min(CLOCKWORK_SPEED_MAX, depth * CLOCKWORK_SPEED_PER_LEVEL)),
    amp: CLOCKWORK_AMP * (1 + Math.min(CLOCKWORK_AMP_MAX, depth * CLOCKWORK_AMP_PER_LEVEL)),
  };
}

/** 「传送砖」: per-ball cooldown between rides, and rides allowed per flight (paddle resets it). */
export const PORTAL_CD = 0.5;
export const PORTAL_TRIPS = 3;

/** 「护盾发生器」: absorbed hits each neighbour gets, climbing past the campaign — one clang is
 * invisible only once damage stacks past one-shotting bricks, which is deep-endless territory,
 * not the knight corridor; the ramp starts where that era starts. */
export function generatorShieldCharges(level: number): number {
  return 1 + Math.floor(Math.max(0, level - 24) / 10);
}

/** 「分裂砖」: children keep this share of the level's hp unit, at this size, set this far apart. */
export const SPLIT_CHILD_SHARE = 0.35;
export const SPLIT_CHILD_SIZE = 0.55;
export const SPLIT_CHILD_GAP = 0.28;

/** 永动引擎: overdrive energy gained while a buff is running. */
export const PERPETUUM_GAIN = 3;

/** Research values shared with the four card descriptions. */
export const relayPercent = (level: number): number => 25 + 15 * level;
// The first rank lets a centred orbital beam reach a neighbouring column on the standard grid.
export const BEAM_PADDING = 16;
export const PULSE_RATE = 0.15;

/** 雷云: the automatic strike's rhythm, and its damage as a multiple of attack power. */
export const THUNDER_INTERVAL = 2.5;
export const THUNDER_DAMAGE = 3;

/**
 * Lingering ground — holes, fire pools, the singularity — takes a character boss at most one blow
 * this often, however fast the zones tick: her parts take hurt by the blow, and a hole chews every
 * 0.12 seconds.
 */
export const AURA_BLOW_CD = 1;

/** 奇点: only the small circle at its core swallows shots — the roaming body grinds bricks and nothing more. */
export const SINGULARITY_CLEAR_RADIUS = 16;

/** 临界质量: bricks shattered per extension, and how much Overdrive can grow in total. */
export const CRITICAL_MASS_KILLS = 5;
export const CRITICAL_MASS_BONUS = 0.5;
export const CRITICAL_MASS_CAP = 6;

/** 过载余波: the shockwave reaches every brick, and what it deals as a multiple of attack power. */
export const AFTERGLOW_RADIUS = 1500;
export const AFTERGLOW_DAMAGE = 2;

/** 「腐蚀蔓延」/「野火」: contagion reach, calibrated inside the void rift's band (r=72 grind,
 * 130 end blast) — a status spreads over a neighbourhood, not half the arena, while the nearest
 * boss-part ring (~100-115 on the humanoid frames) stays reachable. */
export const PLAGUE_RADIUS = 110;
export const WILDFIRE_RADIUS = 100;
/** 「连锁反应」: each link lands this share of the blast before it, so a chain decays
 * geometrically instead of sweeping the field hop after hop at full loudness. */
export const CHAIN_DECAY = 0.6;
/** 棱镜: how far a refracted beam looks for its brick, and its damage as a fraction of attack power. */
export const PRISM_RANGE = 240;
export const PRISM_DAMAGE = 0.5;

/**
 * 「弹反协议」: a blocked shot is batted back as a seeking ball. Charges refill one at a time on
 * this clock — the cap binds hardest exactly when the barrage is thickest, which is the point.
 */
export const PARRY_REFILL = 1.6;
/** Turn rate of a parried ball (rad/s): Guidance lv1's, whatever the build owns. */
export const PARRY_HOMING = 2.4;
/** Seconds a parried ball lives after its one steered hit, bouncing like any child ball. */
export const PARRY_TTL = 4;
/** Parried-ball damage as a fraction of attack power, and 动能回收's raised value and energy kick. */
export const PARRY_DAMAGE = 1.25;
export const PARRY_REBOUND_DAMAGE = 1.9;
export const PARRY_REBOUND_ENERGY = 0.2;

/** 「弱点标线」: how often the densest row is marked, how long the mark lasts, its damage bonus per level. */
export const MARK_INTERVAL = 3.2;
export const MARK_DURATION = 3;
export const MARK_BONUS = 0.36;
/** 「精准标记」: the crossing of the marked row and the broken brick's column takes this again. */
export const MARK_CROSS_MULT = 1.25;

/**
 * 「背水协议」: damage per point of lost shield, per level — counted for at most this many
 * points, so a nearly-empty shield is a bonus, not a payline. Its punch exists only while
 * hurt, which is why its school is 生存 and why it is balanced on the sloppy bot.
 */
export const LAST_STAND_BONUS = 0.08;
export const LAST_STAND_CAP = 3;
/** 「绝境协议」: at exactly one shield — the damage multiplier, and the overdrive gain multiplier.
 *  ×1.25, not ×1.5: stacked on 背水's full share it would read ×2.15 at the very brink, and a
 *  lucky draw that survives there turns the last boss into a walk-over. */
export const BREAKPOINT_MULT = 1.25;
export const BREAKPOINT_OD_GAIN = 2;

/**
 * Capsules read the field. The wall's pressure is 0 until its lowest brick enters this band above
 * the danger line, and 1 at the line — the same reading the line's glow uses.
 */
export const DANGER_BAND = 260;
/** A sinking field is offered more of what tears it down, and less of what only guards the paddle. */
export const PRESSURE_OFFENCE = 1.5;
export const PRESSURE_TIMESTOP = 2;
export const PRESSURE_COVER = 0.4;
/** A low shield sees repair capsules that much more often, at one shield left. */
export const HURT_REPAIR = 1.5;

/** Damage of a completely unupgraded ball, per hit. */
export const BASE_DMG = 10;
export const MAX_HP_BASE = 4;

/**
 * Base score one brick is worth at most, before combo, level and difficulty.
 *
 * Brick HP grows 16% a level and boss parts compound a second geometric growth on top, so a
 * score paid per point of damage reached 1e18 by endless level 100. A brick whose HP is at most
 * this times its weight (`BRICK_HP` / `BOSS_HP`) still scores exactly the damage dealt; a bigger
 * one is scaled down so the whole brick is worth what a brick at the line is. Score then grows
 * about linearly with the level and stays near 1e10 at level 400.
 *
 * Every campaign brick on every difficulty sits under the line — the toughest, a clockwork-tower
 * level-54 wall on the abyss tier, reads 39117 against the line — and the endless mode only
 * crosses it at its first ordinary level, the fifty-sixth (whose second-lap multiplier doubles
 * the walls), so every campaign score is exactly the damage dealt.
 */
export const SCORE_BRICK_CAP = 40000;

export const OVERDRIVE_DURATION = 6;
/** Seconds of typical play needed to fill the overdrive meter, whatever the hit rate is. */
export const OVERDRIVE_FILL_SECONDS = 11;
export const COMBO_TIME = 2.6;

/**
 * Wave sectors (`levels/generator.ts` → `wavesInLevel`). Past the campaign the endless mode pairs
 * consecutive ordinary levels into sectors of this many waves: the next wave opens as soon as one
 * falls, with no draft between them, and the sector pays at its end.
 *
 * Every wave is still a level in its own right — the same brick toughness, its own place on the
 * boss roster, its own draft when the sector settles — so difficulty climbs exactly as it did
 * when every level drafted on its own. What does change is that a sector's first draft arrives
 * one wall late, a small cost the sector bonus below pays back. And it is two because it has to
 * divide the four ordinary levels between two bosses, or a sector would straddle a boss.
 */
export const ENDLESS_WAVES = 2;

/**
 * What clearing a wave sector pays on top of the drafts its waves earned (`session.ts`): one
 * crystal share per wave, the share growing with depth, and a point of shield back. The crystals
 * are sized against a reroll — the benchmark for what crystals buy mid-run — so a cleared sector
 * is worth about seventy per cent of one.
 */
export const SECTOR_CLEAR_CRYSTALS_BASE = 8;
export const SECTOR_CLEAR_CRYSTALS_PER_LEVEL = 2;
export const SECTOR_CLEAR_SHIELD = 1;

/**
 * What it costs to ban one offered card off the draft for the rest of the run (`session.ts`): a
 * base price by the card's rarity, plus an escalation that climbs with every ban already made
 * this run. A ban is worth more than a reroll — it is permanent and aimed, not a fresh roll that
 * may deal the same card again — so its base starts around twice a reroll's; the escalation is
 * the real limiter: three bans in, the next one costs as much as a handful of rerolls, which
 * keeps a crystal-rich run from scrubbing the pool clean.
 */
export const BAN_COST_BASE: Record<Rarity, number> = {
  common: 30,
  rare: 40,
  epic: 50,
  legendary: 65,
  mythic: 80,
};
export const BAN_COST_ESCALATION = 30;

/**
 * What it costs to pin one offered card to its table (`session.ts`): flat, and under a reroll —
 * a pin only keeps a card the player has already been dealt, so it is worth less than the fresh
 * look a reroll buys. It is paid when the pin is asked for and refunded whenever the pin is
 * dropped without having kept anything (unpinned before a reroll, or released with the table),
 * so a pin is only ever paid for once it has done its work. Two stand at most: with the whole
 * table pinned there would be nothing left to reroll.
 */
export const PIN_COST = 20;
export const PIN_MAX = 2;

/** Safety valves. They should never bind in normal play; they exist so a runaway build cannot freeze the frame. */
export const MAX_BALLS = 180;
export const MAX_BULLETS = 36;
export const MAX_HOLES = 6;
export const MAX_DEATHS_PER_FLUSH = 4000;

/**
 * Swarm feed (`world.ts`): a wave enters as one formation, its bottom row this far above the
 * field's own top, and pours down to its lattice slots in `SWARM_POUR_SECONDS` whatever the
 * wave's size (`SWARM_SINK` is the floor speed for the smallest ones).
 */
export const SWARM_ENTRY_MARGIN = GRID.pitchY * 2;
export const SWARM_POUR_SECONDS = 2.5;
export const SWARM_SINK = 70;

/**
 * The swarm mode's protocol clock (`session.ts`): raw damage dealt since the last draft. The
 * first card comes at `SWARM_XP_FIRST`, every next one costs `SWARM_XP_GROWTH` times the one
 * before — kept near the wall's own growth per wave, so a build that keeps pace still drafts
 * about once a wave.
 */
export const SWARM_XP_FIRST = 700;
/**
 * Each draft costs this much more damage than the last: with the walls' own damage clock
 * compounding at ~6% per wave, a 25% curve keeps the early waves drafting quickly (a card a
 * wave at first) and then stretches — a deep run still earns, but a full build (every card at
 * its cap needs ~170 levels) stays out of reach however long the ladder runs. Most builds meet
 * `SWARM_DRAFT_GAP` long before they meet this: the bar that matters is the slower of the two.
 */
export const SWARM_XP_GROWTH = 1.25;
/** Live bricks under which the feed pours the next wave in (`world.ts`). */
export const SWARM_SPAWN_THRESHOLD = 6;
/**
 * The feed's clock (`world.ts`): a wave also pours when this many seconds passed since the last
 * one, whatever still stands — the shmup rule. Clearing fast only buys the next wave sooner;
 * clearing slow means the field stacks.
 */
export const SWARM_WAVE_SECONDS = 90;
/**
 * Minimum gap between two pours (`world.ts`): a hot build can thin the field faster than a
 * wave takes to sink in, and without a floor the feed would flood waves out one after another
 * until the wave count outran every curve in the game.
 */
export const SWARM_POUR_GAP = 1;
/**
 * Minimum game-time between two swarm drafts (`session.ts`): the xp clock measures damage, and
 * a hot build crosses a threshold every few seconds — drafts would crowd out the capsules the
 * same wave pours once did. The overage stays banked, so the cards still all come; they just
 * arrive with room to breathe between them.
 */
export const SWARM_DRAFT_GAP = 18;
/** A swarm boss wave stands on every Nth wave. */
export const SWARM_BOSS_EVERY = 5;
/**
 * How deep (in campaign levels) wave N's wall is built: the wall's durability reads its curve
 * here. Bosses stand shallower, at the wave number itself — a wave-5 boss is the campaign's
 * level-5 boss, whose durability a wave-5 build can actually afford.
 */
export const SWARM_LEVEL_PER_WAVE = 0.4;
/**
 * A swarm boss's price, in walls: her total durability is this many of the current wave's walls.
 * The campaign lattice curve (a 17% climb per level) is tuned for the campaign's shallow lattice
 * rungs and grows into a mountain by the deep waves; pricing her against the wall economy keeps
 * the fight a beat of the ladder instead of a second, steeper one.
 */
export const SWARM_BOSS_WALLS = 0.7;
/**
 * The field's initial acceleration, up to the start of the soft cap.
 */
export const SWARM_SQUEEZE_PER_WAVE = 0.04;
export const SWARM_SQUEEZE_WAVE = 30;
/** After this wave, reach halfway to the standard limit in SWARM_DESCENT_HALF_SPAN waves. */
export const SWARM_SOFT_CAP_WAVE = 100;
export const SWARM_DESCENT_LIMIT = 60;
export const SWARM_DESCENT_HALF_SPAN = 60;
/** Minimum game seconds between a row becoming clearable and reaching the danger line. */
export const SWARM_CLEAR_WINDOW = 2;
/** A broken combo leaves a fading share of its damage bonus only. */
export const SWARM_COMBO_KEEP = 0.7;
export const SWARM_COMBO_FADE = 5;
/**
 * What a swarm wave's wall is worth against the campaign ladder at the wave's own depth
 * (`world.ts`). The ladder was cut for a build that drafts once a level; a swarm build outgrows
 * it several times over between two drafts, and by the middle waves a one-shot wall left nothing
 * standing to mow. The wall is built sturdier: the multiplier ramps in from wave
 * `SWARM_WALL_HP_FROM` (the opening waves keep the campaign's own light bricks) and is whole from
 * wave `SWARM_WALL_HP_FULL` on. Everything the feed adds is worth it — the wave, a swarm boss
 * priced in walls, her summons — and the xp clock reads damage dealt, so a slower build earns its
 * cards at much the pace it did. Hit points alone do not hold the hottest builds (ten times over,
 * the same build still took each brick in one blow): that is the landing hold's job.
 */
export const SWARM_WALL_HP = 2;
export const SWARM_WALL_HP_FROM = 10;
export const SWARM_WALL_HP_FULL = 50;
/**
 * What a character boss costs in the swarm, in blows (`world.ts`). Her parts wear by the blow, not
 * by the point, and how many blows a second a build puts on her spans three orders of magnitude
 * — a piercing build a couple, a blast-heavy one thousands, every chain of her own poured bricks
 * splashing all of her parts at once. Priced by the wave counter, she outgrew what a build
 * drafting on a clock could deliver (deep waves stood for minutes) while a blast-heavy build
 * took her off whole. So the swarm prices her in cards: `SWARM_HERS_BLOWS_PER_DRAFT` blows per
 * card the build has been dealt, kept between `SWARM_HERS_BLOWS_MIN` and `SWARM_HERS_BLOWS_MAX`
 * over her home-level self, her own parts still cutting out their shares of the whole.
 */
export const SWARM_HERS_BLOWS_PER_DRAFT = 20;
export const SWARM_HERS_BLOWS_MIN = 150;
export const SWARM_HERS_BLOWS_MAX = 320;
/**
 * Her clock in the swarm (`world.ts`): she is down within this many seconds whatever the build.
 * The first half is the fight's own — a build that can, wears her honestly — and from half time
 * on, what still stands wears at the pace that lays flat what stood at half time by the end,
 * the build's own blows landing all the while and still shortening it. And her splash is paced:
 * a blast reaching her parts wears at most `SWARM_HERS_SPLASH` blows' worth a second, which is
 * several times what any build without one puts on her, so the blast-heavy build's fight is a
 * beat of the ladder and not a blink. Either constant at zero turns that half off.
 */
export const SWARM_HERS_SECONDS = 40;
export const SWARM_HERS_SPLASH = 12;
/**
 * The swarm's landing hold (`combat.ts`): for this long after a poured brick's row comes under
 * the top line (shortened to preserve SWARM_CLEAR_WINDOW), the brick keeps `SWARM_LAND_KEEP`
 * of its hit points whatever lands on it — ball,
 * blast, chain, beam or corrosion. A wall used to vanish while it was still sliding in, gone
 * inside its own pour time for a hot build, and no amount of hit points held it. The hold is
 * counted row by row as the wall slides in, bottom row first, so the bricks come out of it in
 * the order the balls reach them, and a wave stands about its pour plus the hold. A build that
 * was never erasing walls does not meet it: its bricks already outlived it.
 * Only the feed's own waves carry it — a character boss's poured bricks stay the harvest they
 * were tuned to be. A hold of zero turns it off.
 */
export const SWARM_LAND_HOLD = 2;
export const SWARM_LAND_KEEP = 0.5;

/**
 * Everything the swarm feed reads, by variant (`Run.swarmVariant`). The standard ladder is the
 * constants above, gathered in one table; the frenzy variant is the same mode run hot — the
 * mowing edition. Waves pour sooner and slide in faster, nothing is held back from the ball
 * while a brick lands, the per-wave curves are slackened so the faster feed does not simply
 * halve the run, and the card table is read ahead. `world.ts` and `session.ts` read only this
 * for anything a variant moves, never the constants.
 */
export interface SwarmFeed {
  /** A swarm boss wave stands on every Nth wave. */
  bossEvery: number;
  /** Live bricks under which the feed pours the next wave in. */
  spawnThreshold: number;
  /** The wave clock: a wave also pours when this many seconds passed since the last one. */
  waveSeconds: number;
  /** Minimum gap between two pours. */
  pourGap: number;
  /** How long a wave takes to slide in, whatever its size. */
  pourSeconds: number;
  /** The floor speed of that slide, for the smallest waves. */
  sink: number;
  /**
   * The landing hold: this long after a poured brick's row comes under the top line, the brick
   * keeps `SWARM_LAND_KEEP` of its hit points whatever lands on it. Zero turns it off, and every
   * brick takes what it is dealt from its first frame on the field.
   */
  landHold: number;
  /**
   * How many poured waves make one of the ladder's own: every per-wave curve — the wall's
   * depth, the wall multiplier's ramp, the field's squeeze, a lattice boss's depth — reads the
   * wave counted in these, not as poured. A feed that pours faster climbs at the same pace
   * per minute as the standard ladder; the frenzy variant's is a little under its pour rate,
   * so its ladder still runs a little ahead.
   */
  ladderStride: number;
  /** The character boss's clock: she is down within this many seconds whatever the build. */
  hersSeconds: number;
  /** Minimum game-time between two drafts. */
  draftGap: number;
  /** The damage the first draft costs, and how much each next one costs over the one before. */
  xpFirst: number;
  xpGrowth: number;
  /**
   * How many levels the rarity table climbs per card dealt, and how far ahead of the first
   * card it starts. The standard ladder reads each draft as deep as the cards dealt so far;
   * the frenzy feed reads the same ramp at double pace from four levels in, so the top of the
   * table shows about twice as early and the first tables are already past the commons. What
   * a reroll costs still reads the cards dealt.
   */
  rarityStride: number;
  rarityHead: number;
  /** Whether the deep-table share floor holds (`upgrades/draft.ts`): the endless ladder's rule. */
  rarityFloor: boolean;
  /** The depth that floor holds from, on the table's rarity depth; the ladder's own where unset. */
  rarityFloorFrom: number;
  /**
   * What share of its score's 星尘 a run on this feed is paid (`finish.ts`). The frenzy feed
   * pours three times the bricks in the same minutes and its combo never breaks, so its score
   * runs to thousands of times the standard ladder's: unscaled, one run would buy the shop.
   * At this share it pays about the standard ladder's rate per minute.
   */
  payoutMult: number;
}

const SWARM_STANDARD_FEED: SwarmFeed = {
  bossEvery: SWARM_BOSS_EVERY,
  spawnThreshold: SWARM_SPAWN_THRESHOLD,
  waveSeconds: SWARM_WAVE_SECONDS,
  pourGap: SWARM_POUR_GAP,
  pourSeconds: SWARM_POUR_SECONDS,
  sink: SWARM_SINK,
  landHold: SWARM_LAND_HOLD,
  ladderStride: 1,
  hersSeconds: SWARM_HERS_SECONDS,
  draftGap: SWARM_DRAFT_GAP,
  xpFirst: SWARM_XP_FIRST,
  xpGrowth: SWARM_XP_GROWTH,
  rarityStride: 1,
  rarityHead: 0,
  rarityFloor: false,
  rarityFloorFrom: 0,
  payoutMult: 1,
};

/**
 * The frenzy feed. Calibrated by bot play against the standard ladder, eight seeds
 * (`tests/swarm-frenzy.test.ts` holds the band): three times the pour rate (28 against 9 waves a
 * minute), the top of the card table dealt about twice as often, and the ladder counted 1.6
 * poured waves to the standard's one — so a run keeps its length in minutes while three times
 * the bricks fall on the way, and the boss cadence follows the ladder, or the fights would take
 * over a feed this quick. No landing hold: a wave is mown as it lands, and the cards come faster
 * and read ahead to keep the mowing accelerating.
 */
export const SWARM_FRENZY_FEED: SwarmFeed = {
  bossEvery: 10,
  spawnThreshold: 10,
  waveSeconds: 45,
  pourGap: 0.5,
  pourSeconds: 1.4,
  sink: 110,
  landHold: 0,
  ladderStride: 1.6,
  hersSeconds: 30,
  draftGap: 12,
  xpFirst: 500,
  xpGrowth: 1.16,
  rarityStride: 2,
  rarityHead: 4,
  rarityFloor: true,
  // The fourth card on (table depth 12): the floor the endless ladder holds from depth 26.
  rarityFloorFrom: 12,
  payoutMult: 0.05,
};

/** The feed a swarm run of `variant` pours. */
export function swarmFeed(variant: SwarmVariant): SwarmFeed {
  return variant === 'frenzy' ? SWARM_FRENZY_FEED : SWARM_STANDARD_FEED;
}

/**
 * Base hit points of a plain brick at a given level.
 *
 * It grows ~16% per level on purpose — slower than a typical build's damage — so ordinary bricks
 * stay one- or two-hit all run and the challenge comes from count, pace, hazards and boss HP.
 */
export function hpUnit(level: number): number {
  return Math.round(10 * Math.pow(1.16, Math.max(1, level) - 1));
}

/**
 * Boss HP multiplier per level.
 *
 * Balls hit a compact boss far less often than they hit a full brick field, so on top of
 * `hpUnit` bosses scale with a small base that grows about as fast as a decent build's DPS:
 * fights stay comparable in length, and a runaway synergy build still melts them.
 */
export function bossScale(level: number): number {
  return 0.13 * Math.pow(1.17, Math.max(1, level) - 1);
}
