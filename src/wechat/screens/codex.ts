/**
 * The codex screen (图鉴) as a widget tree on the shared dialog frame: six tabs over one
 * scrolling body.
 *
 * Mirrors the DOM dialog entry for entry: upgrades grouped by rarity (undiscovered ones marked,
 * their requirement line and tag chips under the copy), the reactions with their element
 * recipes, the buff capsules, the Boss roster, the 拾遗 fragments grouped by their story line
 * (unowned ones locked), and the how-to-play rules. Every row is the DOM `.codex-row`: the
 * entry's own sigil in a leading column beside the text, a rarity bar down the left edge. The
 * copy keeps its inline emphasis as styled stretches. Descriptions come from the shared content
 * readers, so a language switch re-renders them. Pure view — the shell owns the save and the
 * tab state.
 */

import { t } from '../../core/i18n';
import type { Portrait } from '../portrait';
import {
  bossCodexCode,
  bossCodexDesc,
  bossCodexEntries,
  bossCodexName,
  bossCodexTitle,
} from '../../game/bossCodex';
import { BUFFS } from '../../game/buffs/defs';
import { buffColor } from '../../game/buffs/present';
import { REACTIONS } from '../../game/levels/definitions';
import { RELIC_LINES, RELICS, relicBody, relicTitle } from '../../game/economy/relics';
import { UPGRADES } from '../../game/upgrades/defs';
import { RARITY_INFO, RARITY_ORDER, TAG_INFO, upgradeColor } from '../../game/upgrades/present';
import type { Rarity } from '../../game/upgrades/types';
import {
  buffDesc,
  buffName,
  reactionDesc,
  reactionName,
  reactionRecipe,
  rarityName,
  tagName,
  upgradeDescribe,
  upgradeName,
  upgradeNameById,
} from '../../i18n/content';
import { rgba } from '../../ui/canvas/theme';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  chip,
  label,
  panel,
  paragraph,
  portrait,
  row,
  ruled,
  sigil,
  spacer,
  type Widget,
} from '../../ui/canvas/widgets';
import { backButton, dialogHead, dialogScreen, markupSpans, type DialogFrame } from './frame';

export type CodexTab = 'upgrades' | 'reactions' | 'buffs' | 'bosses' | 'relics' | 'rules';

export interface CodexState {
  tab: CodexTab;
  /** Upgrade ids this save has ever been offered or taken (the save's `discovered`). */
  discovered: ReadonlySet<string>;
  /** 拾遗 fragment ids owned so far (the save's `economy.relics`). */
  relics: ReadonlySet<string>;
  /** Loaded Boss portraits, by roster id; absent = still loading, null = failed (sigil stands in). */
  portraits: Readonly<Record<string, Portrait | null>>;
}

export interface CodexActions {
  back(): void;
  setTab(tab: CodexTab): void;
}

/** The tab list, exported for the boss-codex sync test: a Boss tab is part of the contract. */
export const TABS: { id: CodexTab; label: string }[] = [
  { id: 'upgrades', label: t('codex.tabUpgrades') },
  { id: 'reactions', label: t('codex.tabReactions') },
  { id: 'buffs', label: t('codex.tabBuffs') },
  { id: 'bosses', label: t('codex.tabBosses') },
  { id: 'relics', label: t('codex.tabRelics') },
  { id: 'rules', label: t('codex.tabRules') },
];

const GOLD = 0xffd24a;
/** `.codex-body`'s `padding-right`. */
const BODY_INSET = 8;
/** `.codex-group`'s `margin-bottom`, its heading's, and `.codex-row`'s. */
const GROUP_GAP = 22;
const HEAD_GAP = 10;
const ROW_GAP = 8;
/** The DOM breakpoint that tightens the rows (a 44px art column 10px from the text). */
const PHONE_MAX = 760;

interface Env {
  phone: boolean;
  m: TextMeasurer;
}

/** A group: its heading, then its rows. */
function group(head: Widget, rows: Widget[]): Widget {
  return ruled([[0, head], ...rows.map((r, i) => [i === 0 ? HEAD_GAP : ROW_GAP, r] as [number, Widget])]);
}

/** The tab bodies: the groups 22px apart, the first flush with the body's top. */
function groups(list: Widget[]): Widget {
  return ruled(list.map((g, i) => [i === 0 ? 0 : GROUP_GAP, g] as [number, Widget]));
}

/** The `.desc`: 14px at a 1.7 line height, its `<b>`s in the entry's own colour. */
function desc(html: string, emphasis: string, opts: { next?: boolean } = {}): Widget {
  return paragraph('', {
    size: opts.next ? 13 : 14,
    color: opts.next ? 'inkDim' : 'ink',
    lineHeight: 1.7,
    spans: markupSpans(html, emphasis),
  });
}

/** The `p.req`: 12px gold. */
function req(text: string): Widget {
  return paragraph(text, { size: 12, colorOverride: rgba(GOLD, 1), lineHeight: 1.5 });
}

/** A group heading: 12px at 800, tracked a third of an em, in the group's colour (plain ink when none). */
function groupHead(text: string, colour: number = 0xeaf2ff): Widget {
  return label(text, {
    size: 12,
    weight: '800',
    spacing: 12 * 0.3,
    lineHeight: 1.5,
    colorOverride: rgba(colour, 1),
  });
}

/**
 * The row's `header`: the name over its code and notes (a level note, the undiscovered mark), on
 * one line while they fit and wrapped onto the next otherwise, the small lines sitting on the
 * name's baseline.
 */
function entryHead(name: string, code: string, ...notes: (string | null)[]): Widget {
  const small = (text: string): Widget =>
    label(text, { size: 10, weight: '700', color: 'inkFaint', spacing: 2.6, lineHeight: 1.5 });
  return row(
    [
      label(name, { size: 17, weight: '800', spacing: 17 * 0.06, lineHeight: 1.5 }),
      small(code),
      ...notes.filter((note): note is string => note !== null).map(small),
    ],
    { gap: 10, rowGap: 10, align: 'baseline', wrap: true, justify: 'start' },
  );
}

/**
 * The DOM `.codex-row`: a leading art column (a sigil, or a Boss's own portrait), the text block
 * beside it, and the 3px rarity bar down the left edge — a border in the DOM, so the padding
 * sits inside it — over a faintly lit panel. The art stands at the top of the row, or centres
 * against the text (the Boss rows).
 */
function codexRow(
  art: Widget | null,
  bar: number,
  text: Widget[],
  env: Env,
  opts: { centre?: boolean; opacity?: number } = {},
): Widget {
  // The text block takes whatever the art column leaves (the grid's `minmax(0, 1fr)`).
  const body = panel(text, { padding: 0, gap: 0, bg: false, stroke: false, stretch: true });
  return panel(
    [
      art
        ? row([art, body], {
            gap: env.phone ? 10 : 14,
            align: opts.centre ? 'center' : 'start',
            justify: 'start',
          })
        : body,
    ],
    {
      padding: 12,
      paddingLeft: 17,
      paddingRight: 15,
      gap: 0,
      box: {
        fill: 'rgba(255, 255, 255, 0.025)',
        stroke: 'rgba(255, 255, 255, 0.07)',
        strokeW: 1,
        bar: rgba(bar, 1),
      },
      opacity: opts.opacity,
    },
  );
}

export function codexTree(
  state: CodexState,
  actions: CodexActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const env: Env = { phone: width <= PHONE_MAX, m };
  const tabs = row(
    TABS.map((tab) =>
      button(tab.label, () => actions.setTab(tab.id), {
        variant: 'tab',
        selected: state.tab === tab.id,
        size: 14,
        paddingH: env.phone ? 13 : 18,
        padV: env.phone ? 7 : 8,
      }),
    ),
    // `#codex-tabs` wraps: every tab keeps its natural width, 4px apart, 2px between the lines.
    { gap: 4, rowGap: 2, align: 'start', justify: 'start', wrap: true },
  );
  const frame: DialogFrame = {
    head: [
      ...dialogHead('CODEX', t('codex.title'), { sub: progressLine(state), viewportH: height }),
      spacer(20),
      tabs,
      spacer(14),
    ],
    headGap: 0,
    body: panel([tabBody(state, env)], { padding: 0, bleed: -BODY_INSET, gap: 0, bg: false, stroke: false }),
    foot: [backButton(t('common.back'), actions.back)],
  };
  return dialogScreen(frame, width, height, m);
}

function progressLine(state: CodexState): string {
  switch (state.tab) {
    case 'upgrades':
      return t('codex.progressUpgrades', {
        n: state.discovered.size,
        total: UPGRADES.length,
      });
    case 'reactions':
      return t('codex.progressReactions');
    case 'buffs':
      return t('codex.progressBuffs');
    case 'bosses':
      return t('codex.progressBosses');
    case 'relics':
      return t('codex.progressRelics', { n: state.relics.size, total: RELICS.length });
    default:
      return t('codex.progressRules');
  }
}

function tabBody(state: CodexState, env: Env): Widget {
  switch (state.tab) {
    case 'upgrades':
      return groups(upgradeGroups(state, env));
    case 'reactions':
      // The one shelf with no heading of its own: the rows start flush with the body.
      return groups([ruled(reactions(env).map((r) => [ROW_GAP, r] as [number, Widget]))]);
    case 'buffs':
      // Buffs belong to the resonance school, so the group takes its colour.
      return groups([
        group(
          groupHead(`POWER-UPS · ${t('codex.tabBuffs')} × ${BUFFS.length}`, TAG_INFO.resonance.color),
          buffs(env),
        ),
      ]);
    case 'bosses':
      return groups(bossGroups(state, env));
    case 'relics':
      return groups(relicGroups(state, env));
    default:
      return rulesBody();
  }
}

function reactions(env: Env): Widget[] {
  const art = env.phone ? 44 : 56;
  return REACTIONS.map((reaction) =>
    codexRow(
      sigil(`reaction:${reaction.id}`, reaction.color, art),
      reaction.color,
      [
        entryHead(reactionName(reaction), reaction.en, null),
        // The recipe reads as one big tinted line (the DOM `.recipe`).
        spacer(4),
        paragraph(reactionRecipe(reaction), {
          size: 20,
          weight: '800',
          colorOverride: rgba(reaction.color, 1),
          lineHeight: 1.5,
        }),
        spacer(6),
        desc(reactionDesc(reaction), rgba(reaction.color, 1)),
      ],
      env,
    ),
  );
}

function buffs(env: Env): Widget[] {
  const art = env.phone ? 44 : 56;
  return BUFFS.map((def) => {
    const color = buffColor(def.id);
    return codexRow(
      sigil(`buff:${def.id}`, def.color, art),
      color,
      [
        entryHead(
          buffName(def),
          def.code,
          def.duration > 0 ? t('codex.buffTimed', { n: def.duration }) : t('codex.buffInstant'),
        ),
        spacer(6),
        desc(buffDesc(def), rgba(color, 1)),
      ],
      env,
    );
  });
}

/**
 * The Boss roster: character bosses by their campaign sector, then the lattice bosses the
 * endless mode cycles through. A Boss's row carries her own art in the leading column — the DOM
 * codex's `.codex-portrait`: her stage picture, 绯樱 laid out whole, a brick body for the
 * lattice bosses — until it loads, the procedural sigil stands in. The roster derives itself
 * from the registries (`tests/boss-codex.test.ts` guards it), so a new boss needs only its
 * `codex.bossDesc` copy.
 */
function bossGroups(state: CodexState, env: Env): Widget[] {
  const out: Widget[] = [];
  let rows: Widget[] = [];
  let kind: 'character' | 'lattice' | null = null;
  let head: Widget | null = null;
  const flush = (): void => {
    if (head !== null) out.push(group(head, rows));
  };
  for (const entry of bossCodexEntries()) {
    if (entry.kind !== kind) {
      flush();
      kind = entry.kind;
      rows = [];
      head = groupHead(
        t(entry.kind === 'character' ? 'codex.bossGroupCharacter' : 'codex.bossGroupLattice'),
        entry.color,
      );
    }
    const where = [
      entry.level !== null ? t('codex.bossLevel', { n: entry.level }) : null,
      entry.endlessFrom !== null ? t('codex.bossEndless', { n: entry.endlessFrom }) : null,
    ]
      .filter(Boolean)
      .join(t('common.listSep'));
    const loaded = state.portraits[entry.id];
    const art =
      loaded && loaded.source
        ? portrait(loaded.source, loaded.width, loaded.height, 96, 128, rgba(entry.color, 0.4))
        : sigil(`boss:${entry.id}`, entry.color, env.phone ? 44 : 56);
    rows.push(
      codexRow(
        art,
        entry.color,
        [
          entryHead(bossCodexName(entry), bossCodexCode(entry), where),
          spacer(6),
          req(bossCodexTitle(entry)),
          spacer(6),
          desc(bossCodexDesc(entry), rgba(entry.color, 1)),
        ],
        env,
        { centre: true },
      ),
    );
  }
  flush();
  return out;
}

/**
 * The 拾遗 tab: fragments grouped by their story line, the DOM dialog's order. An unowned
 * fragment shows only its locked shape — no title, no body — at 55%.
 */
function relicGroups(state: CodexState, env: Env): Widget[] {
  return RELIC_LINES.map((line) => {
    const relics = RELICS.filter((relic) => relic.line === line);
    const got = relics.filter((relic) => state.relics.has(relic.id)).length;
    return group(
      groupHead(`${t(`codex.relicLine.${line}`)} · ${got}/${relics.length}`),
      relics.map((relic) => {
        const has = state.relics.has(relic.id);
        return codexRow(
          null,
          0xeaf2ff,
          [
            ruled([
              [
                0,
                label(has ? relicTitle(relic.id) : '？？？', {
                  size: 17,
                  weight: '800',
                  spacing: 17 * 0.06,
                  lineHeight: 1.5,
                }),
              ],
              [
                6,
                paragraph(has ? relicBody(relic.id) : t('codex.relicLocked'), { size: 14, lineHeight: 1.7 }),
              ],
            ]),
          ],
          env,
          { opacity: has ? 1 : 0.55 },
        );
      }),
    );
  });
}

/** Upgrades grouped by rarity, legendary side first — the DOM order. */
function upgradeGroups(state: CodexState, env: Env): Widget[] {
  const art = env.phone ? 44 : 56;
  const out: Widget[] = [];
  for (const rarity of [...RARITY_ORDER].reverse()) {
    const defs = UPGRADES.filter((def) => def.rarity === rarity);
    if (defs.length === 0) continue;
    const info = RARITY_INFO[rarity as Rarity];
    out.push(
      group(
        groupHead(`${info.en} · ${rarityName(rarity)} × ${defs.length}`, info.color),
        defs.map((def) => {
          const color = upgradeColor(def.tags, def.rarity);
          const requires = def.requires
            ? Object.entries(def.requires)
                .map(([id, min]) => `${upgradeNameById(id)} Lv${min}`)
                .join('、')
            : '';
          return codexRow(
            sigil(def.id, color, art),
            info.color,
            [
              ruled([
                [
                  0,
                  entryHead(
                    upgradeName(def),
                    def.code,
                    def.maxLevel > 1 ? t('codex.maxLevel', { n: def.maxLevel }) : t('codex.unique'),
                    state.discovered.has(def.id) ? null : t('codex.undiscovered'),
                  ),
                ],
                [6, desc(upgradeDescribe(def, 1), rgba(color, 1))],
                ...(def.maxLevel > 1
                  ? [
                      [
                        2,
                        desc(
                          t('codex.maxedDesc', { desc: upgradeDescribe(def, def.maxLevel) }),
                          rgba(color, 1),
                          { next: true },
                        ),
                      ] as [number, Widget],
                    ]
                  : []),
                ...(requires ? [[6, req(t('codex.requires', { list: requires }))] as [number, Widget]] : []),
                [
                  8,
                  row(
                    def.tags.map((tag) => chip(tagName(tag), TAG_INFO[tag]?.color ?? color)),
                    { gap: 6, align: 'start', justify: 'start', wrap: true },
                  ),
                ],
              ]),
            ],
            env,
          );
        }),
      ),
    );
  }
  return out;
}

/**
 * The how-to-play rules: the DOM `.rules` — a heading over its body for each rule, the bodies
 * at 14px on a 1.8 line height in ink-dim, their `<b>`s in plain ink.
 */
function rulesBody(): Widget {
  const sections: [string, string][] = [
    [t('codex.ruleTarget'), t('codex.ruleTargetBody')],
    [t('codex.ruleCatch'), t('codex.ruleCatchBody')],
    [t('codex.ruleBullets'), t('codex.ruleBulletsBody')],
    [t('rally.title'), t('rally.rules')],
    [t('codex.ruleOverdrive'), t('codex.ruleOverdriveBody')],
    [t('codex.ruleBuild'), t('codex.ruleBuildBody', { n: UPGRADES.length })],
    [t('codex.ruleBuffs'), t('codex.ruleBuffsBody')],
    [t('codex.ruleRiposte'), t('codex.ruleRiposteBody')],
    [t('codex.rulePins'), t('codex.rulePinsBody')],
    [t('codex.ruleMechanisms'), t('codex.ruleMechanismsBody')],
    [t('codex.ruleCompanions'), t('codex.ruleCompanionsBody')],
    [t('codex.ruleSwarm'), t('codex.ruleSwarmBody')],
    [t('codex.ruleCrystals'), t('codex.ruleCrystalsBody')],
  ];
  // `.rules`: an 18px margin over every heading but the first, 6px under it, 8px under a body.
  return ruled(
    sections.flatMap(([heading, body], i) => [
      [
        i === 0 ? 0 : 18,
        label(heading, { size: 13, weight: '700', color: 'accent', spacing: 13 * 0.26, lineHeight: 1.8 }),
      ],
      [
        6,
        paragraph('', {
          size: 14,
          color: 'inkDim',
          lineHeight: 1.8,
          spans: markupSpans(body, 'rgba(234, 242, 255, 1)'),
        }),
      ],
    ]),
  );
}
