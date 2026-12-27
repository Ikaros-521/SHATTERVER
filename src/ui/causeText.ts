import { formatNumber } from '../core/math';
import { RNG, hashString } from '../core/rng';
import { dict, t } from '../core/i18n';
import { bossName } from '../i18n/content';
import { APP_VERSION } from '../core/version';
import { DEALT_COLORS, hitColor } from '../game/damageColors';
import {
  dominantKind,
  recentHits,
  type DealtBy,
  type HitKind,
  type HitRecord,
  type ShotOrigin,
  type TakenBy,
} from '../game/damageLog';
import { BOSSES } from '../game/levels/definitions';
import { RALLY_LEVELS } from '../game/bossRally';
import type { Run } from '../game/run';

/**
 * The loss, in words. Shared by the DOM results screen and the WeChat shell: both build a
 * `CauseData` from the run's hit log through this one module, which touches no DOM and no
 * renderer — only the dictionaries — so the two platforms cannot drift apart in what they tell
 * the player. Colours travel as numbers; each surface paints them its own way.
 */

/** A damage category, as the run report names it: label, hue, share of the total. */
export interface DealtShare {
  label: string;
  color: number;
  /** Share of the run's total damage, 0..1. */
  pct: number;
}

/** One kind of shield loss, as the report names it. */
export interface TakenShare {
  label: string;
  color: number;
  amount: number;
}

/** One line of the pre-defeat timeline, pre-formatted for plain-text surfaces. */
export interface CauseRow {
  /** Seconds before the end, formatted `-8.2s`. */
  when: string;
  /** The source in the reader's language. */
  label: string;
  /** Shields this hit cost. */
  amount: number;
  color: number;
  prev: number;
  hp: number;
  /** The whole line, `label  -1  4→3`, for surfaces that print plain rows. */
  text: string;
}

/** The whole loss, in words. `null` fields mean "nothing to say here". */
export interface CauseData {
  /** The hit that ended the run: label, hue, and the shield's step. */
  last: { text: string; color: number; prev: number; hp: number } | null;
  timeline: CauseRow[];
  taken: TakenShare[];
  dealt: DealtShare[];
  /** The应对 line for the dominant kind, when one dominates. */
  tip: string | null;
  /** The narrator's line for a lost run, picked by the run's own seed. */
  quote: string | null;
}

/** Who threw it, in the reader's language: 「妮姆芙 · Paradise Song」. */
export function originLabel(origin: ShotOrigin | undefined, kind: HitKind): string {
  if (!origin) return t(`log.kinds.${kind}`);
  // A cried skill shows the name the fight announced; the pattern key reads only when unnamed.
  const skill = origin.skill ? t(`log.skills.${origin.skill}`) : '';
  const move = skill || t(`log.moves.${origin.move}`);
  if (origin.boss === 'turret') return t('log.from', { boss: t('log.bossTurret'), move });
  const charName = t(`characterBoss.${origin.boss}.name`);
  const boss = charName !== `characterBoss.${origin.boss}.name` ? charName : latticeName(origin.boss);
  return t('log.from', { boss, move });
}

/** A lattice boss's localized name, or the raw id when the roster has moved on. */
function latticeName(id: string): string {
  const def = BOSSES.find((boss) => boss.id === id);
  return def ? bossName(def) : id;
}

/** What the shield was lost to, in words, for one record. */
export function hitLabel(rec: HitRecord): string {
  if (rec.kind === 'breach') return t('log.breachLabel');
  return originLabel(rec.origin, rec.kind);
}

/** The same damage channel covers both standing zones and timed rings. */
export function hitTipKey(hit: HitRecord): string {
  if (hit.origin && Object.prototype.hasOwnProperty.call(RALLY_LEVELS, hit.origin.move)) return 'rally.tip';
  return 'log.tips.' + hit.kind;
}

/** The shield losses, as the report counts them: one entry per kind that took anything. */
export function takenShares(taken: TakenBy): TakenShare[] {
  const out: TakenShare[] = [];
  // The debug channel reads too: a test-hook run's report must not claim an untouched shield
  // while its timeline shows five losses.
  for (const kind of ['bullet', 'beam', 'strike', 'breach', 'debug'] as const) {
    const amount = taken[kind] ?? 0;
    if (amount > 0) out.push({ label: t(`log.kinds.${kind}`), color: hitColor(kind), amount });
  }
  return out;
}

/** The dealt damage, as the report shares it: one entry per category worth at least half a percent. */
export function dealtShares(dealt: DealtBy): DealtShare[] {
  const total = dealt.ball + dealt.secondary + dealt.dot + dealt.area;
  if (total <= 0) return [];
  const shares: DealtShare[] = [
    { key: 'ball', label: 'ball' },
    { key: 'secondary', label: 'trigger' },
    { key: 'dot', label: 'dot' },
    { key: 'area', label: 'area' },
  ].flatMap(({ key, label }) => {
    const amount = dealt[key as keyof DealtBy] ?? 0;
    const pct = amount / total;
    return pct >= 0.005
      ? [{ label: t(`log.dealt.${label}`), color: DEALT_COLORS[key as keyof DealtBy], pct }]
      : [];
  });
  return shares;
}

/**
 * The loss, built from the run's log. `endTime` is the run time the run stopped at; a lost run
 * ends on its last hit, a won run on its last cleared level. The quote is picked from the run's
 * own seed and clock, so re-renders and language switches show the same line.
 */
export function buildCause(run: Run, endTime: number, lost: boolean): CauseData {
  const last = run.hits[run.hits.length - 1] ?? null;
  const rows = lost ? recentHits(run.hits, endTime) : [];
  const fatal = last && lost ? last : null;
  const tipKind = lost ? dominantKind(run.takenBy) : null;
  return {
    last: fatal
      ? {
          text: hitLabel(fatal),
          color: hitColor(fatal.kind),
          prev: fatal.hp + fatal.amount,
          hp: fatal.hp,
        }
      : null,
    timeline: rows.map((rec) => {
      const label = hitLabel(rec);
      return {
        when: `-${(endTime - rec.t).toFixed(1)}s`,
        label,
        amount: rec.amount,
        text: `${label}  -${formatNumber(rec.amount)}  ${rec.hp + rec.amount}→${rec.hp}`,
        color: hitColor(rec.kind),
        prev: rec.hp + rec.amount,
        hp: rec.hp,
      };
    }),
    taken: takenShares(run.takenBy),
    dealt: dealtShares(run.dealtBy),
    tip: tipKind
      ? t('over.causeTip', {
          tip: t(fatal && fatal.kind === tipKind ? hitTipKey(fatal) : 'log.tips.' + tipKind),
        })
      : null,
    quote: lost ? pickQuote(run) : null,
  };
}

/** One narrator line for a lost run, chosen from the run's own seed: stable across re-renders. */
function pickQuote(run: Run): string {
  const quotes = dict().over.quotes;
  if (quotes.length === 0) return '';
  const rng = new RNG(hashString(`defeat:${run.seed}:${Math.round(run.time * 10)}`));
  return rng.pick(quotes) ?? '';
}

/**
 * The diagnostics readout: version, mode, seed, build, the totals and every hit with its raw ids.
 * Plain text, made to be pasted into a bug report — this is what makes a loss reproducible.
 */
export function diagnosticText(run: Run, endTime: number, lost: boolean): string {
  const lines: string[] = [];
  lines.push(`SHATTERVERSE ${APP_VERSION} run diag`);
  lines.push(
    `mode=${run.mode} diff=${run.difficulty} won=${!lost} seed=${run.seed} level=${run.level} time=${run.time.toFixed(1)}s`,
  );
  const build = Object.entries(run.upgrades)
    .filter(([, level]) => level > 0)
    .map(([id, level]) => `${id}=${level}`)
    .join(' ');
  lines.push(`build: ${build || '(none)'}`);
  lines.push(
    `taken: bullet=${run.takenBy.bullet ?? 0} beam=${run.takenBy.beam ?? 0} strike=${run.takenBy.strike ?? 0} breach=${run.takenBy.breach ?? 0}`,
  );
  lines.push(
    `dealt: ball=${Math.round(run.dealtBy.ball)} secondary=${Math.round(run.dealtBy.secondary)} dot=${Math.round(run.dealtBy.dot)} area=${Math.round(run.dealtBy.area)}`,
  );
  lines.push(`hits (${run.hits.length}):`);
  for (const rec of run.hits) {
    const origin = rec.origin ? ` origin=${rec.origin.boss}/${rec.origin.move}${rec.origin.skill ? `/${rec.origin.skill}` : ''}` : '';
    const x = rec.x !== undefined ? ` x=${Math.round(rec.x)}` : '';
    lines.push(
      `  ${rec.t.toFixed(1)}s L${rec.level} ${rec.kind}${origin}${x} hp ${rec.hp + rec.amount}->${rec.hp}${rec.secondWind ? ' secondWind' : ''}`,
    );
  }
  lines.push(`end: ${endTime.toFixed(1)}s lost=${lost}`);
  return lines.join('\n');
}
