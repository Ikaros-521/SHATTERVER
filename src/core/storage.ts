import { DEFAULT_LANG, isLang, type Lang } from './i18n';
import { xhsStorage } from '../xhs/platform';
import { wxStorageRead, wxStorageRemove, wxStorageWrite } from './wxstorage';
import { DEFAULT_DIFFICULTY, isDifficultyId, type DifficultyId } from '../game/difficulty';
import { bossesDownedThrough } from '../game/characterBoss';
import { isStarterSort, type StarterSortId } from '../game/starters';
import { isSupplyId } from '../game/economy/catalog';
import { DAILY_MISSION_MAP, isDailyMissionId } from '../game/economy/dailies';
import { isBallSkinId, isBgSkinId, isPaddleSkinId, isSkinId } from '../render/skins';
import { isTier, type Tier } from '../render/governor';
import type { QualityLevel } from '../render/layout';
import { decodeSave, encodeSave } from './savecodec';
import { APP_VERSION } from './version';
import { freshResearch, restoreResearch, type ResearchState } from '../game/research';
import { clampSwarmVariant, type SwarmVariant } from '../game/run';

export interface Settings {
  /** 0..1 */
  music: number;
  sfx: number;
  shake: boolean;
  flashes: boolean;
  /** The paddle's catch reaction: its squash, its flash, the catch's own light show. */
  paddleFx: boolean;
  /** The additive light blooms: halos, flares and the bloom pass. */
  glow: boolean;
  quality: QualityLevel;
  /** Optional fixed run seed. Empty string means "random every run". */
  seed: string;
  /** The difficulty tier preselected on the starter screen. */
  difficulty: DifficultyId;
  /**
   * The clock rate preselected on the starter screen for the endless and swarm modes: 'double'
   * or 'triple' opens those runs at that multiple of the standard pace. The campaign and the
   * daily challenge ignore it, and a run already in play keeps the pace it opened with.
   */
  speed: 'normal' | 'double' | 'triple';
  /**
   * The feed the starter screen preselects for the swarm mode (`config.ts`, `swarmFeed`): the
   * standard ladder or the frenzy variant. The other modes ignore it, and a run already in
   * play keeps the feed it opened with.
   */
  swarmVariant: SwarmVariant;
  /**
   * The starter screen's overdrive switch: on, and a full meter fires itself the frame it
   * fills — the player never presses the button. Off by default, so the burst stays the
   * player's own call. A run reads it once, as it opens, whichever entry opened it.
   */
  autoOverdrive: boolean;
  /** The sort order the starter screen arranges its protocol roster in. */
  starterSort: StarterSortId;
  /** True once the first-run tutorial has been shown (finished or skipped) on this device. */
  tutorialSeen: boolean;
  /**
   * Version whose release notes this device has already been shown, e.g. `0.3.0`; empty when none
   * has. A fresh save starts out having seen the running version — there is nothing to update
   * from — while a save written before the changelog existed reads as empty, so that device is
   * shown the notes once on its next launch.
   */
  changelogSeen: string;
  /** Interface language. Chinese is the default regardless of the browser locale. */
  language: Lang;
}

export interface Records {
  research: ResearchState;
  /** Furthest level reached (1-based) in each mode. */
  bestCampaign: number;
  bestEndless: number;
  /** Furthest wave survived in the swarm mode (its own ladder, no longer folded into endless). */
  bestSwarm: number;
  /**
   * Furthest wave survived in the swarm's frenzy variant: its own ladder, kept apart from the
   * standard feed's — the frenzy pours three times the waves in the same minutes.
   */
  bestFrenzy: number;
  bestScore: number;
  /** Best frenzy score. The feed's score curve is its own, so it never touches `bestScore`. */
  bestFrenzyScore: number;
  runs: number;
  wins: number;
  bricks: number;
  /** Upgrade ids that have ever been offered or taken. Drives the codex's "discovered" state. */
  discovered: string[];
  /** Character boss ids this device has ever defeated, in a run that counts. Drives the 典藏's card unlocks. */
  bossDefeated: string[];
  /** Set once this save has been through the acquisition ceremony flow (a first earn, or the catch-up reveal). */
  revealIntroduced: boolean;
  /** Finished runs, newest first, trimmed to HISTORY_CAP. The local leaderboard is derived from this. */
  history: RunRecord[];
}

/** One run's 星尘 payout, quoted on the results screen. */
export interface EconomyPayout {
  /** The raw run share, before the daily soft cap. Doubled on the day's first scoring run. */
  earned: number;
  /** The run share actually paid. */
  runPaid: number;
  /** True when the daily cap halved part of the run share. */
  halved: boolean;
  gift: number;
  firstUse: number;
  milestones: number;
  /** How many milestones settled with this run (they may be zero even when the reward is not). */
  milestoneCount: number;
  /** Daily missions this run completed; their reward bypasses the daily cap. */
  missions: number;
  /** Achievement tiers settled with this run; bypasses the daily cap like every one-time reward. */
  achievements: number;
  /** The 拾遗 fragment this run dropped, when one did. The id resolves in the UI dictionaries. */
  relic?: string;
  total: number;
}

/** One finished run, as shown on the leaderboard and the share card. */
export interface RunRecord {
  mode: 'campaign' | 'endless' | 'swarm';
  /** Set when a swarm run poured the frenzy feed; absent on the standard ladder and every other mode. */
  frenzy?: true;
  /** Difficulty tier the run was played on. Older saves read as standard. */
  difficulty: DifficultyId;
  score: number;
  /** Sector reached: `levelsCleared + 1` on a loss, the last sector on a win. */
  level: number;
  /** Display code of that sector, e.g. "2-3". */
  code: string;
  name: string;
  combo: number;
  damage: number;
  kills: number;
  time: number;
  won: boolean;
  /** Epoch ms. */
  date: number;
  seed: number;
  /** upgrade id → level at the end of the run. */
  build: Record<string, number>;
}

/** Per-pattern play counters the milestone conditions read. All accumulate forever. */
export interface EconomyCounters {
  perfects: number;
  capsules: number;
  overdrives: number;
  reactions: number;
  bosses: number;
  /** Sectors cleared without taking a hit. */
  flawless: number;
  /** Sectors cleared inside the swift-clear window. */
  swift: number;
  /** Bricks shattered, lifetime total. */
  bricks: number;
  /** Per-run peaks the achievement ladders grade; the best a single run has ever shown. */
  bestReactions: number;
  /** Riposte battings, lifetime and per-run peak: what the parry achievement grades. */
  parries: number;
  bestParries: number;
  /** Blocked shots, lifetime and per-run peak: what the block achievement grades. */
  blocks: number;
  perfectBlocks: number;
  bestBlocks: number;
  bestPerfectBlocks: number;
  bestOverdrives: number;
  bestPerfects: number;
  bestFlawless: number;
  bestBosses: number;
}

/** One daily mission's progress inside `EconomyState.daily`. */
export interface DailyMissionState {
  id: string;
  progress: number;
  done: boolean;
}

/** The per-day loop: the first-run double and the day's three missions (see economy/dailies). */
export interface DailyState {
  /** Local day key this state belongs to (`YYYY-MM-DD`), for the lazy daily reset. */
  date: string;
  /** True once the day's first scoring run has had its run share doubled. */
  doubled: boolean;
  /** Scoring runs settled today. */
  runs: number;
  missions: DailyMissionState[];
}

/** What a finished season paid; quoted by the menu banner until the next rollover. */
export interface SeasonSettlement {
  /** Absolute month index the settlement belongs to (`year * 12 + month`). */
  index: number;
  /** The best rank snapshot the season saw, when its channel could report one. */
  rank: number | null;
  /** Stardust paid with the settlement; always at least `SEASON_REWARD`. */
  reward: number;
}

/**
 * Best month-window rank per board this season, keyed by board tab id (`'all-time'`,
 * `'mode-endless'`, …). Only the Toy channel fills it today; structural here, with the payout
 * tables living in `game/season`.
 */
export type SeasonBest = Record<string, number>;

/**
 * The daily challenge's state (「每日挑战」, see `game/daily`): the day it was last settled,
 * whether that day's scored run is spent, and the best score it paid.
 */
export interface ChallengeState {
  /** Local day key (`YYYY-MM-DD`) this state belongs to. */
  date: string;
  /** True once today's scored challenge has been settled. */
  done: boolean;
  /** The best score today's scored run paid. */
  best: number;
}

/** The monthly season loop (see `game/season` for the rules and the payout). */
export interface SeasonState {
  /** Absolute month index this state belongs to; 0 means a fresh save that has not armed yet. */
  index: number;
  /** Scoring runs settled inside the current season. */
  runs: number;
  /** Best month-window rank per board so far; empty until a channel reports one. */
  best: SeasonBest;
  /** The finished season's settlement, or null while none has been paid. */
  settled: SeasonSettlement | null;
}

/**
 * Everything the 星尘商店 owns: the wallet, what has been bought and carried, milestone progress
 * and the aggregate counters the milestones read. Earned only by playing — nothing here can be
 * bought with money (see `game/economy/coins.ts` for the earning rules).
 */
export interface EconomyState {
  /** Spendable balance. */
  stardust: number;
  /** Everything ever earned; the progress tab shows it so spending never reads as loss. */
  lifetime: number;
  /** Purchased protocol ids (`game/economy/catalog`). */
  protocols: string[];
  /** Owned supply ids. */
  supplies: string[];
  /** Owned cosmetic skin ids (`render/skins`): ball looks, paddle looks and backdrop themes. */
  skins: string[];
  /** The equipped ball skin id, or null for the free stock look 「原色」. */
  skinBall: string | null;
  /** The equipped paddle skin id, or null for the stock paddle. */
  skinPaddle: string | null;
  /** The equipped backdrop theme id, or null for the chapters' own palettes. */
  skinBg: string | null;
  /** Supplies carried into the next run; bounded by the earned slot count. */
  loadout: string[];
  /** Companions bought with stardust (`game/companions.ts`). One cleared on her own level needs no purchase. */
  companions: string[];
  /** Companions carried into the next run, in the order they take their turns; bounded by the earned seats. */
  party: string[];
  /** Carried companions set to wait for the player's word rather than throwing on their own. */
  partyManual: string[];
  /**
   * The skill each companion is carried with, by her id and the skill's kind (`CompanionPick.skill`).
   * Left out, the one she comes with. Kept past her leaving the party, so that taking her back
   * brings her back as she was left.
   */
  partySkills: Record<string, string>;
  /** The one catalog item the menu and results screens nudge towards; null clears it. */
  wishlist: string | null;
  /** The unowned supply riding along free for the next run; spent the moment that run opens. */
  trialSupply: string | null;
  /** Earned milestone ids; they settle automatically, there is no claim step. */
  milestones: string[];
  /** Achievement id → tiers already settled (`game/economy/achievements`). */
  achievements: Record<string, number>;
  /** 拾遗 fragment ids owned so far (`game/economy/relics`). */
  relics: string[];
  /** Scoring runs since the last relic drop; the pity guarantee reads this. */
  relicDry: number;
  /** Upgrade kinds whose first-use bonus has already been paid. */
  firstUsed: Record<string, boolean>;
  firstGift: boolean;
  /** Local day key of `dailyRunCoins` (`YYYY-MM-DD`), for the daily soft cap. */
  dailyDate: string;
  /** Run earnings counted against today's soft cap; one-time rewards bypass it. */
  dailyRunCoins: number;
  /** The daily loop: first-run double and the day's missions (`game/economy/dailies`). */
  daily: DailyState;
  /** The monthly season loop: run count, rank snapshot and the last settlement (`game/season`). */
  season: SeasonState;
  /** The daily challenge's day gate and best (`game/daily`). */
  challenge: ChallengeState;
  /** Best combo ever, so combo milestones survive the 50-run history cap. */
  bestCombo: number;
  /** Campaign wins per difficulty tier; first-clear milestones read this. */
  winsByDifficulty: Partial<Record<DifficultyId, number>>;
  /** Campaign wins per opening protocol; the styles milestone reads the free four. */
  winsByStarter: Record<string, number>;
  /** Runs opened with each protocol; the starter screen's 「常用」 sort reads this. */
  picksByStarter: Record<string, number>;
  counters: EconomyCounters;
}

export interface SaveData {
  version: 2;
  settings: Settings;
  records: Records;
  economy: EconomyState;
  /**
   * What this device has learned about its own speed: the render step the quality governor last
   * settled on, when that is below the player's choice. Null until the governor steps down, and
   * cleared as soon as the player picks a quality by hand.
   */
  device: Tier | null;
}

/** Oldest runs fall off the local leaderboard beyond this. */
export const HISTORY_CAP = 50;

/**
 * The pace a starter-screen clock setting opens a run at. Both shells read the save's setting
 * once, when a run opens, and hand the scale to the session.
 */
export const SPEED_SCALE_BY_SETTING = { normal: 1, double: 2, triple: 3 } as const;

/**
 * Local-storage key of the save. The stored value is an obfuscated blob (see `savecodec`), not
 * plaintext JSON — a pre-obfuscation plaintext save under the same key still loads, and the next
 * `storeSave` re-writes it obfuscated.
 */
export const SAVE_KEY = 'shatterverse.save.v1';

export const DEFAULT_SETTINGS: Settings = {
  music: 0.55,
  sfx: 0.8,
  shake: true,
  flashes: true,
  paddleFx: true,
  glow: true,
  quality: 'high',
  seed: '',
  difficulty: DEFAULT_DIFFICULTY,
  speed: 'normal',
  swarmVariant: 'standard',
  autoOverdrive: false,
  starterSort: 'default',
  tutorialSeen: false,
  changelogSeen: APP_VERSION,
  language: DEFAULT_LANG,
};

export const DEFAULT_RECORDS: Records = {
  research: freshResearch(),
  bestCampaign: 0,
  bestEndless: 0,
  bestSwarm: 0,
  bestFrenzy: 0,
  bestScore: 0,
  bestFrenzyScore: 0,
  runs: 0,
  wins: 0,
  bricks: 0,
  discovered: [],
  bossDefeated: [],
  revealIntroduced: false,
  history: [],
};

export const DEFAULT_ECONOMY: EconomyState = {
  stardust: 0,
  lifetime: 0,
  protocols: [],
  supplies: [],
  skins: [],
  skinBall: null,
  skinPaddle: null,
  skinBg: null,
  loadout: [],
  companions: [],
  party: [],
  partyManual: [],
  partySkills: {},
  wishlist: null,
  trialSupply: null,
  milestones: [],
  firstUsed: {},
  firstGift: false,
  dailyDate: '',
  dailyRunCoins: 0,
  daily: { date: '', doubled: false, runs: 0, missions: [] },
  season: { index: 0, runs: 0, best: {}, settled: null },
  challenge: { date: '', done: false, best: 0 },
  achievements: {},
  relics: [],
  relicDry: 0,
  bestCombo: 0,
  winsByDifficulty: {},
  winsByStarter: {},
  picksByStarter: {},
  counters: {
    perfects: 0,
    capsules: 0,
    overdrives: 0,
    reactions: 0,
    bosses: 0,
    flawless: 0,
    swift: 0,
    bricks: 0,
    bestReactions: 0,
    parries: 0,
    bestParries: 0,
    blocks: 0,
    perfectBlocks: 0,
    bestBlocks: 0,
    bestPerfectBlocks: 0,
    bestOverdrives: 0,
    bestPerfects: 0,
    bestFlawless: 0,
    bestBosses: 0,
  },
};

/** A fresh economy state, with every collection re-created so saves never share arrays. */
export function defaultEconomy(): EconomyState {
  return {
    ...DEFAULT_ECONOMY,
    protocols: [],
    supplies: [],
    skins: [],
    loadout: [],
    companions: [],
    party: [],
    partyManual: [],
    partySkills: {},
    milestones: [],
    firstUsed: {},
    winsByDifficulty: {},
    winsByStarter: {},
    picksByStarter: {},
    counters: { ...DEFAULT_ECONOMY.counters },
    daily: { ...DEFAULT_ECONOMY.daily, missions: [] },
    season: { ...DEFAULT_ECONOMY.season, best: {} },
    challenge: { ...DEFAULT_ECONOMY.challenge },
    achievements: {},
    relics: [],
  };
}

export function defaultSave(): SaveData {
  // The array fields are re-created: spreading DEFAULT_RECORDS would share one array between saves.
  return {
    version: 2,
    settings: { ...DEFAULT_SETTINGS },
    records: { ...DEFAULT_RECORDS, research: freshResearch(), discovered: [], bossDefeated: [], history: [] },
    economy: defaultEconomy(),
    device: null,
  };
}

/**
 * Best-effort retro credits for a save from before the shop existed, from whatever the history
 * still holds: the best combo and the campaign wins per difficulty. The history is capped at
 * fifty runs, so this recovers progress approximately — close enough for milestone credit.
 */
function migrateEconomy(records: Records): EconomyState {
  const economy = defaultEconomy();
  for (const record of records.history) {
    economy.bestCombo = Math.max(economy.bestCombo, record.combo);
    if (record.mode === 'campaign' && record.won) {
      economy.winsByDifficulty[record.difficulty] = (economy.winsByDifficulty[record.difficulty] ?? 0) + 1;
    }
  }
  return economy;
}

/**
 * Coerces one stored economy state, keeping every well-formed field and dropping the rest.
 * Public because the Toy wallet mirror parses a cloud copy with the same rules (see
 * `net/toywallet.ts`); a malformed mirror therefore reads as "no wallet", never as corruption.
 */
export function parseEconomyState(raw: unknown): EconomyState | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Partial<EconomyState>;
  const economy = defaultEconomy();
  const num = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  const count = (value: unknown, target: Record<string, number>): void => {
    if (!value || typeof value !== 'object') return;
    for (const [id, n] of Object.entries(value as Record<string, unknown>)) {
      const parsed = num(n);
      if (parsed > 0) target[id] = parsed;
    }
  };

  economy.stardust = num(e.stardust);
  economy.lifetime = Math.max(economy.stardust, num(e.lifetime));
  economy.protocols = Array.isArray(e.protocols)
    ? e.protocols.filter((id): id is string => typeof id === 'string').slice(0, 64)
    : [];
  economy.supplies = Array.isArray(e.supplies) ? e.supplies.filter(isSupplyId) : [];
  // Skins: only real catalog ids survive, and an equip is kept only when it names an owned skin of
  // its own kind — a hand-edited save cannot wear something the wallet never bought.
  economy.skins = Array.isArray(e.skins) ? e.skins.filter(isSkinId) : [];
  economy.skinBall = isBallSkinId(e.skinBall) && economy.skins.includes(e.skinBall) ? e.skinBall : null;
  economy.skinPaddle =
    isPaddleSkinId(e.skinPaddle) && economy.skins.includes(e.skinPaddle) ? e.skinPaddle : null;
  economy.skinBg = isBgSkinId(e.skinBg) && economy.skins.includes(e.skinBg) ? e.skinBg : null;
  economy.loadout = Array.isArray(e.loadout) ? e.loadout.filter(isSupplyId) : [];
  // Companions: ids are checked against the roster where they are used (`game/companions.ts`), so
  // that a save from a build with a longer roster keeps names this one does not know rather than
  // losing them. Here they need only be strings, once each, in the order saved.
  const ids = (value: unknown, cap: number): string[] => {
    if (!Array.isArray(value)) return [];
    const out: string[] = [];
    for (const id of value) {
      if (typeof id === 'string' && id.length <= 32 && !out.includes(id)) out.push(id);
      if (out.length >= cap) break;
    }
    return out;
  };
  economy.companions = ids(e.companions, 64);
  economy.party = ids(e.party, 16);
  economy.partyManual = ids(e.partyManual, 16).filter((id) => economy.party.includes(id));
  // Chosen skills are kept the same way — companion id → skill kind, strings both — and checked
  // against the roster where they are used. A companion taken out of the party keeps her choice.
  economy.partySkills = {};
  if (e.partySkills && typeof e.partySkills === 'object' && !Array.isArray(e.partySkills)) {
    for (const [id, kind] of Object.entries(e.partySkills as Record<string, unknown>).slice(0, 64)) {
      if (id.length <= 32 && typeof kind === 'string' && kind.length <= 32) economy.partySkills[id] = kind;
    }
  }
  economy.wishlist = typeof e.wishlist === 'string' ? e.wishlist : null;
  // A trial only ever names a real supply; anything else reads as no trial at all.
  economy.trialSupply = typeof e.trialSupply === 'string' && isSupplyId(e.trialSupply) ? e.trialSupply : null;
  economy.milestones = Array.isArray(e.milestones)
    ? e.milestones.filter((id): id is string => typeof id === 'string').slice(0, 128)
    : [];
  economy.firstUsed = {};
  if (e.firstUsed && typeof e.firstUsed === 'object') {
    for (const [id, flag] of Object.entries(e.firstUsed as Record<string, unknown>)) {
      if (flag === true) economy.firstUsed[id] = true;
    }
  }
  economy.firstGift = e.firstGift === true;
  economy.dailyDate = typeof e.dailyDate === 'string' ? e.dailyDate.slice(0, 10) : '';
  economy.dailyRunCoins = num(e.dailyRunCoins);
  // The daily loop state: keep the well-formed fields, rebuild the rest. An empty date (or a
  // mission set that no longer matches its day's draw) re-rolls onto today at the next settle,
  // so a mangled entry can only cost today's progress, never the wallet.
  if (e.daily && typeof e.daily === 'object') {
    const d = e.daily as Partial<DailyState>;
    economy.daily.date = typeof d.date === 'string' ? d.date.slice(0, 10) : '';
    economy.daily.doubled = d.doubled === true;
    economy.daily.runs = num(d.runs);
    if (Array.isArray(d.missions)) {
      for (const entry of d.missions) {
        if (!entry || typeof entry !== 'object') continue;
        const m = entry as Partial<DailyMissionState>;
        if (!isDailyMissionId(m.id)) continue;
        economy.daily.missions.push({
          id: m.id,
          progress: Math.min(num(m.progress), DAILY_MISSION_MAP[m.id].target),
          done: m.done === true,
        });
      }
    }
  }
  // The season state: every field well-formed or back to a fresh save. A negative or missing
  // index reads as "not armed yet", which the next settle or launch re-arms onto today. The
  // per-board rank record is structural — keys are board tab ids the payout tables filter, so
  // an unknown key costs nothing and a known one must be a placed rank.
  if (e.season && typeof e.season === 'object') {
    const s = e.season as Partial<SeasonState>;
    economy.season.index = num(s.index);
    economy.season.runs = num(s.runs);
    if (s.best && typeof s.best === 'object') {
      const entries = Object.entries(s.best as Record<string, unknown>).filter(
        (entry): entry is [string, number] =>
          typeof entry[0] === 'string' &&
          entry[0].length <= 24 &&
          typeof entry[1] === 'number' &&
          Number.isFinite(entry[1]) &&
          entry[1] >= 1,
      );
      for (const [id, rank] of entries.slice(0, 8)) {
        economy.season.best[id] = Math.floor(rank);
      }
    }
    if (s.settled && typeof s.settled === 'object') {
      const t = s.settled as Partial<SeasonSettlement>;
      const index = num(t.index);
      const reward = num(t.reward);
      if (index > 0 && reward > 0) {
        economy.season.settled = {
          index,
          rank:
            typeof t.rank === 'number' && Number.isFinite(t.rank) && t.rank >= 1 ? Math.floor(t.rank) : null,
          reward,
        };
      }
    }
  }
  // The honor layer: achievements keep only well-formed tier counts, relics keep short unique
  // string ids. Both are structural here — the def tables in `game/economy` decide what a key
  // actually means, so a key this build does not know simply idles.
  if (e.achievements && typeof e.achievements === 'object') {
    const rows = Object.entries(e.achievements as Record<string, unknown>).filter(
      (entry): entry is [string, number] =>
        typeof entry[0] === 'string' &&
        entry[0].length <= 32 &&
        typeof entry[1] === 'number' &&
        Number.isFinite(entry[1]) &&
        entry[1] >= 0,
    );
    for (const [id, tiers] of rows.slice(0, 48)) {
      economy.achievements[id] = Math.min(8, Math.floor(tiers));
    }
  }
  if (Array.isArray(e.relics)) {
    for (const id of e.relics) {
      if (typeof id === 'string' && id.length <= 32 && !economy.relics.includes(id)) {
        economy.relics.push(id);
      }
      if (economy.relics.length >= 64) break;
    }
  }
  economy.relicDry = num(e.relicDry);
  economy.bestCombo = num(e.bestCombo);
  count(e.winsByDifficulty, economy.winsByDifficulty as Record<string, number>);
  count(e.winsByStarter, economy.winsByStarter);
  count(e.picksByStarter, economy.picksByStarter);
  if (e.counters && typeof e.counters === 'object') {
    for (const key of Object.keys(economy.counters) as (keyof EconomyCounters)[]) {
      economy.counters[key] = num((e.counters as unknown as Record<string, unknown>)[key]);
    }
  }
  // The daily challenge: day key well-formed or empty (an empty date reads as a fresh day),
  // the gate a boolean, the best a plain count.
  if (e.challenge && typeof e.challenge === 'object') {
    const c = e.challenge as Partial<ChallengeState>;
    economy.challenge.date = typeof c.date === 'string' ? c.date.slice(0, 10) : '';
    economy.challenge.done = c.done === true;
    economy.challenge.best = num(c.best);
  }
  return economy;
}

/** Loads the save, repairing anything missing or malformed so a corrupted entry can never brick the game. */
export function loadSave(): SaveData {
  const save = defaultSave();
  let raw: unknown;
  try {
    const stored = readStored(SAVE_KEY);
    // Obfuscated blobs decode here. A null decode means "not one of ours" — a missing key or a
    // pre-obfuscation plaintext save — and falls through to the JSON below. A blob that fails its
    // checksum (tampered or corrupted) also decodes to null, and the plaintext parse then throws,
    // so both read as the fresh save the repair path already handles.
    raw = JSON.parse(decodeSave(stored) ?? stored ?? 'null');
  } catch {
    return save;
  }
  if (!raw || typeof raw !== 'object') return save;
  const data = raw as Partial<SaveData>;
  const settings: Partial<Settings> = data.settings ?? {};
  const records: Partial<Records> = data.records ?? {};
  const num = (value: unknown, fallback: number, lo = 0, hi = Number.MAX_SAFE_INTEGER): number =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : fallback;
  const bool = (value: unknown, fallback: boolean): boolean =>
    typeof value === 'boolean' ? value : fallback;

  save.settings = {
    music: num(settings.music, DEFAULT_SETTINGS.music, 0, 1),
    sfx: num(settings.sfx, DEFAULT_SETTINGS.sfx, 0, 1),
    shake: bool(settings.shake, DEFAULT_SETTINGS.shake),
    flashes: bool(settings.flashes, DEFAULT_SETTINGS.flashes),
    paddleFx: bool(settings.paddleFx, DEFAULT_SETTINGS.paddleFx),
    glow: bool(settings.glow, DEFAULT_SETTINGS.glow),
    quality:
      settings.quality === 'low' || settings.quality === 'medium' || settings.quality === 'high'
        ? settings.quality
        : 'high',
    seed: typeof settings.seed === 'string' ? settings.seed.slice(0, 24) : '',
    difficulty: isDifficultyId(settings.difficulty) ? settings.difficulty : DEFAULT_DIFFICULTY,
    speed:
      settings.speed === 'double' || settings.speed === 'triple' ? settings.speed : 'normal',
    swarmVariant: clampSwarmVariant(settings.swarmVariant),
    autoOverdrive: bool(settings.autoOverdrive, DEFAULT_SETTINGS.autoOverdrive),
    starterSort: isStarterSort(settings.starterSort) ? settings.starterSort : DEFAULT_SETTINGS.starterSort,
    tutorialSeen: bool(settings.tutorialSeen, DEFAULT_SETTINGS.tutorialSeen),
    // Deliberately not the default: only a save that predates the field lacks it, and that
    // device has never seen the notes.
    changelogSeen: typeof settings.changelogSeen === 'string' ? settings.changelogSeen.slice(0, 16) : '',
    language: isLang(settings.language) ? settings.language : DEFAULT_SETTINGS.language,
  };
  const bestCampaign = Math.floor(num(records.bestCampaign, 0));
  // A save predating the defeat record backfills from its deepest campaign reach: a campaign is
  // linear, so having cleared past a boss's home level means she went down on the way (a loss ON
  // level L is a reach of L with L's boss still standing — hence the strict comparison).
  const bossDefeated = Array.isArray(records.bossDefeated)
    ? Array.from(
        new Set(records.bossDefeated.filter((id): id is string => typeof id === 'string')),
      )
    : bossesDownedThrough(bestCampaign);
  save.records = {
    research: freshResearch(),
    bestCampaign,
    bestEndless: Math.floor(num(records.bestEndless, 0)),
    bestSwarm: Math.floor(num(records.bestSwarm, 0)),
    bestFrenzy: Math.floor(num(records.bestFrenzy, 0)),
    bestScore: Math.floor(num(records.bestScore, 0)),
    bestFrenzyScore: Math.floor(num(records.bestFrenzyScore, 0)),
    runs: Math.floor(num(records.runs, 0)),
    wins: Math.floor(num(records.wins, 0)),
    bricks: Math.floor(num(records.bricks, 0)),
    discovered: Array.isArray(records.discovered)
      ? records.discovered.filter((id): id is string => typeof id === 'string')
      : [],
    bossDefeated,
    // Absent on every save that predates the ceremony: absent reads as false, so a loyal
    // player's menu hands them their catch-up reveal exactly once.
    revealIntroduced: bool(records.revealIntroduced, false),
    history: Array.isArray(records.history)
      ? records.history
          .slice(0, HISTORY_CAP)
          .map(parseRunRecord)
          .filter((record): record is RunRecord => record !== null)
          .sort((a, b) => b.date - a.date)
      : [],
  };
  // A stored economy state is kept field by field; anything else (a v1 save, a corrupted one)
  // migrates from the records, so old progress still counts towards the milestones.
  save.economy = parseEconomyState(data.economy) ?? migrateEconomy(save.records);
  save.records.research = restoreResearch(records.research, save.records.history, save.economy.firstUsed);
  // Only the two known fields are kept, and only when they name a real step.
  save.device = isTier(data.device) ? { quality: data.device.quality, scale: data.device.scale } : null;
  return save;
}

/** Coerces one stored entry, dropping anything malformed rather than keeping a half-record. */
function parseRunRecord(raw: unknown): RunRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<RunRecord>;
  if (r.mode !== 'campaign' && r.mode !== 'endless' && r.mode !== 'swarm') return null;
  const num = (value: unknown, fallback = 0): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const build: Record<string, number> = {};
  if (r.build && typeof r.build === 'object') {
    for (const [id, level] of Object.entries(r.build)) {
      if (typeof level === 'number' && Number.isFinite(level) && level > 0) build[id] = Math.floor(level);
    }
  }
  return {
    mode: r.mode,
    ...(r.mode === 'swarm' && r.frenzy === true ? { frenzy: true as const } : {}),
    difficulty: isDifficultyId(r.difficulty) ? r.difficulty : 'standard',
    score: Math.max(0, Math.floor(num(r.score))),
    level: Math.max(1, Math.floor(num(r.level, 1))),
    code: typeof r.code === 'string' ? r.code.slice(0, 12) : '',
    name: typeof r.name === 'string' ? r.name.slice(0, 24) : '',
    combo: Math.max(0, Math.floor(num(r.combo))),
    damage: Math.max(0, num(r.damage)),
    kills: Math.max(0, Math.floor(num(r.kills))),
    time: Math.max(0, num(r.time)),
    won: r.won === true,
    date: Math.max(0, Math.floor(num(r.date))),
    seed: Math.floor(num(r.seed)),
    build,
  };
}

/**
 * Inserts a finished run into the local leaderboard (newest first) and returns its score rank:
 * 1-based, competition style, so tied scores share a rank. Oldest entries beyond the cap drop off.
 */
export function addRunRecord(records: Records, record: RunRecord): number {
  records.history.unshift(record);
  if (records.history.length > HISTORY_CAP) records.history.length = HISTORY_CAP;
  return runRank(records.history, record.score);
}

/** Rank of a score among a history: 1 plus how many stored runs scored strictly higher. */
export function runRank(history: RunRecord[], score: number): number {
  return 1 + history.filter((entry) => entry.score > score).length;
}

export function storeSave(save: SaveData): void {
  try {
    // Obfuscated on every platform: the WeChat package stores through the same codec.
    writeStored(SAVE_KEY, encodeSave(JSON.stringify(save)));
  } catch {
    // Storage can be unavailable (private mode, quota). The game works fine without persistence.
  }
}

/** Reads one raw storage string; null when the key is absent or storage is unavailable. */
export function readStored(key: string): string | null {
  try {
    if (__XHS__) return xhsStorage.read(key);
    return __WECHAT__ ? wxStorageRead(key) : localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Writes one raw storage string, swallowing the unavailable-storage cases like storeSave does. */
export function writeStored(key: string, value: string): void {
  try {
    if (__XHS__) xhsStorage.write(key, value);
    else if (__WECHAT__) wxStorageWrite(key, value);
    else localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode, quota). The game works fine without persistence.
  }
}

/** Drops one storage key entirely; absent keys and unavailable storage are both fine. */
export function removeStored(key: string): void {
  try {
    if (__XHS__) xhsStorage.write(key, null);
    else if (__WECHAT__) wxStorageRemove(key);
    else localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable (private mode, quota). The game works fine without persistence.
  }
}
