/**
 * The build lab's display rules for the WeChat shell: the one-tap route preview the menu, the
 * results screen and the 流派研究 screen share, the HUD's trial and arcade labels, and the
 * wording of the guides the pause screen shows.
 *
 * `ui/research.ts` and `ui/arcade.ts` hold the DOM panels' own copies of these lines; they are
 * restated here side-by-side on purpose (see `menumodel.ts`), so the DOM UI is never touched
 * mid-flight. Every rule below is the DOM's, in the DOM's order; only the rendering differs.
 *
 * Pure: a save (and a world, where a label reads one) in, strings out.
 */

import { t } from '../core/i18n';
import type { SaveData } from '../core/storage';
import {
  ORBIT_DAYS,
  PATHS,
  nextUpgrade,
  pathProgress,
  rotationAt,
  suggestPath,
  trialOpen,
  type BuildPath,
  type PathId,
  type ResearchState,
} from '../game/research';
import { TRIALS } from '../game/trials';
import { MASTER_GOAL, type ArcadeId } from '../game/arcade';
import { DRIVES, driveById, type Drive } from '../game/drives';
import { FUSIONS, TRICK_COLORS, type TrickKind } from '../game/fusion';
import type { World } from '../game/world';
import { dayKey } from '../game/economy/coins';
import { dailyMissionsFor } from '../game/economy/dailies';
import { starterDesc, starterName, upgradeNameById } from '../i18n/content';
import type { LabLinkModel } from '../ui/canvas/lablink';

/** A trial's star line: its goal, with the live value in front of the target while one is shown. */
export function goal(id: PathId, value?: number): string {
  return `${t('research.' + id)}  ${value === undefined ? '' : value + '/'}${TRIALS[id].target}`;
}

/** The HUD's level slot during a trial (the DOM `trialLabel`): the goal, ticking as the run reads. */
export function trialLabel(id: PathId, value: number): string {
  return '★ ' + goal(id, value);
}

/** A fusion by its own name, a primary protocol by its protocol name. */
export function arcadeName(id: ArcadeId): string {
  const drive = driveById(id);
  return drive ? starterName(drive) : t('arcade.' + id);
}

/** The HUD's level slot during a 融合场 stage (the DOM `arcadeLabel`): the meter, or the count of styles. */
export function arcadeLabel(id: ArcadeId, world: World): string {
  const play = world.tricks!;
  if (id === 'master') return t('arcade.master') + ' ' + play.moves.size + '/' + MASTER_GOAL;
  return arcadeName(id) + ' · ' + (play.charge === 2 ? t('arcade.ready') : play.charge + '/2');
}

/** Where a path's build record stands: the next card it wants, or that it is complete. */
export function nextText(path: BuildPath, levels: Record<string, number>): string {
  const id = nextUpgrade(path, levels);
  return id
    ? t('research.next', { name: upgradeNameById(id), n: (levels[id] ?? 0) + 1 })
    : t('research.ready');
}

/** A path's mark on the list and the previews: a star won, a clear without one, open, or locked. */
export function statusMark(
  state: ResearchState,
  p: BuildPath,
  featured: BuildPath,
): '★' | '✓' | '▷' | '◇' {
  if (state.stars.includes(p.id)) return '★';
  if (state.bestMs[p.id]) return '✓';
  return trialOpen(state, p) || p === featured ? '▷' : '◇';
}

export interface ResearchPreview {
  /** The path the preview routes to — the DOM `ResearchPanel.preview`'s return value. */
  path: BuildPath;
  /** The link's title: 「流派研究 · <capstone>」. */
  title: string;
  /** The line under the title: the note, the summary and the progress, joined as the DOM joins them. */
  line: string;
  mark: '★' | '✓' | '▷' | '◇';
  /** True once the rotation's days lit the ring around the mark. */
  ring: boolean;
}

/**
 * The one-tap route preview the menu and the debrief share: an explicit goal if one is tracked,
 * else a trial this build just opened (the debrief's `before` is the record as it stood), else
 * the suggested path for the build — the last recorded build on the menu, the run's on the debrief.
 */
export function researchPreview(
  save: SaveData,
  build?: Record<string, number>,
  before?: Record<string, number>,
): ResearchPreview {
  const state = save.records.research;
  const rotation = rotationAt();
  const advanced =
    before &&
    !state.tracked &&
    PATHS.find((p) => pathProgress(p, state.peaks)[0] > pathProgress(p, before)[0]);
  const path = advanced || suggestPath(state, build ?? save.records.history[0]?.build);
  const open = trialOpen(state, path) && !state.bestMs[path.id];
  const featured = rotation.today === path && state.rotation.last !== rotation.key;
  const summary = featured ? t('research.today') : open ? t('research.unlocked') : nextText(path, state.peaks);
  const [n, total] = pathProgress(path, state.peaks);
  const added = before ? n - pathProgress(path, before)[0] : 0;
  const note = added > 0 ? t('research.gained', { n: added }) : state.tracked ? t('research.tracking') : '';
  return {
    path,
    title: `${t('research.title')} · ${upgradeNameById(path.id)}`,
    line: [note, summary, `${n}/${total}`].filter(Boolean).join(' · '),
    mark: statusMark(state, path, rotation.today),
    ring: state.rotation.days >= ORBIT_DAYS,
  };
}

/** The route preview as the launch link draws it (the DOM `preview`'s own button fill). */
export function labLinkOf(preview: ResearchPreview): LabLinkModel {
  return {
    title: preview.title,
    line: preview.line,
    sigil: preview.path.id,
    color: preview.path.color,
    mark: preview.mark,
    ring: preview.ring,
  };
}

/** The menu footer's task shortcut (the DOM `menu-missions`): today's missions, done of dealt. */
export function missionsLine(save: SaveData): string {
  const daily = save.economy.daily;
  const today = dayKey();
  const done = daily.date === today ? daily.missions.filter((mission) => mission.done).length : 0;
  return `${t('shop.dailyTitle')}  ${done}/${dailyMissionsFor(today).length}  ›`;
}

/** The menu's 融合场 entry count: the stars won, of the six there are. */
export function arcadeCount(save: SaveData): string {
  return `★ ${save.records.research.stars.length}/${PATHS.length}  ›`;
}

/** One line of a guide: a bold lead in the stage's colour, then its plain remainder (may be empty). */
export interface GuideLine {
  lead: string;
  rest: string;
}

/**
 * A primary protocol's guide (the DOM `driveGuide`): with the run's levels, the protocol's own
 * line leads; the two jet protocols carry their extra note; then one line per upgrade it
 * previews, ticked where the run already owns it.
 */
export function driveGuideLines(drive: Drive, levels?: Record<string, number>): GuideLine[] {
  const lines: GuideLine[] = [];
  if (levels) lines.push({ lead: starterName(drive), rest: ' · ' + starterDesc(drive) });
  if (drive.id === 'flarejet' || drive.id === 'tidejet') lines.push({ lead: '', rest: t('drive.jet') });
  for (const id of drive.upgrades) {
    lines.push({
      lead: `${levels?.[id] ? '✓ ' : ''}${upgradeNameById(id)}`,
      rest: ' · ' + t(`drive.${drive.id}.${id}`),
    });
  }
  return lines;
}

/** Every 花式 move with its colour — the pause guide's three words, in the DOM's order. */
export const TRICK_MOVES: readonly { kind: TrickKind; color: number }[] = (
  ['pierce', 'fan', 'spin'] as const
).map((kind) => ({ kind, color: TRICK_COLORS[kind] }));

/** The choices of the 融合场's fusion tab, in the DOM's order. */
export const ARCADE_COMBOS: readonly ArcadeId[] = [...FUSIONS.map((f) => f.id), 'master'];

/** The 融合场's two tabs: the fusions, then the primary protocols. */
export const ARCADE_GROUPS = ['combos', 'primaries'] as const;
export type ArcadeGroup = (typeof ARCADE_GROUPS)[number];

/** Which tab a stage belongs to: a primary protocol's, or the fusions'. */
export function groupOf(id: ArcadeId): ArcadeGroup {
  return driveById(id) ? 'primaries' : 'combos';
}

/** The stage a tab opens on when switched to (the DOM `ArcadePanel.render`'s own picks). */
export function groupDefault(group: ArcadeGroup): ArcadeId {
  return group === 'primaries' ? DRIVES[0]!.id : 'network';
}

/** The colour a stage's detail is drawn in: a primary's own, a fusion's own, gold for the rest. */
export function arcadeTint(id: ArcadeId): number {
  return driveById(id)?.color ?? FUSIONS.find((f) => f.id === id)?.color ?? 0xffdf7c;
}

/** The two cards a stage is built from, named; the master challenge has none of its own. */
export function arcadeHint(id: ArcadeId): string {
  const cards = driveById(id)?.upgrades ?? FUSIONS.find((f) => f.id === id)?.pair;
  return cards ? cards.map(upgradeNameById).join(' + ') : t('arcade.six');
}

/** The sigil a stage's card wears: a primary's own protocol mark, else its recipe's first card. */
export function arcadeMark(id: ArcadeId, detail = false): string {
  const drive = driveById(id);
  if (drive) return `starter:${id}`;
  const pair = FUSIONS.find((f) => f.id === id)?.pair;
  return detail ? (pair?.[1] ?? 'overclock') : (pair?.[0] ?? 'calibration');
}
