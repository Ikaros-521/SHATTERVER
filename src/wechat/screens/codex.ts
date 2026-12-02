/**
 * The codex screen (强化图鉴) as a widget tree: six tabs over the same scroll body.
 *
 * Mirrors the DOM dialog: upgrades grouped by rarity (undiscovered ones marked), the reactions
 * with their element recipes, the buff capsules, the Boss roster, the 拾遗 fragments grouped by
 * their story line, and the how-to-play rules. Descriptions come from the shared content
 * readers, so a language switch re-renders them. Every row is the DOM `.codex-row`: the entry's
 * own sigil in a leading column beside the text, a rarity bar down the left edge. Pure view —
 * the shell owns the save and the tab state.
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
  upgradeDescribe,
  upgradeName,
  upgradeNameById,
} from '../../i18n/content';
import { rgba } from '../../ui/canvas/theme';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  label,
  layoutWidget,
  panel,
  paragraph,
  portrait,
  row,
  scroll,
  sigil,
  spacer,
  type ScrollWidget,
  type Widget,
} from '../../ui/canvas/widgets';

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

export function codexTree(
  state: CodexState,
  actions: CodexActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const pad = Math.max(16, Math.min(26, width * 0.045));

  const children: Widget[] = [
    label('CODEX', { size: 11, color: 'accent', weight: '700', alpha: 0.85 }),
    label(t('codex.title'), { size: 24, weight: '900' }),
    label(progressLine(state), { size: 12, color: 'inkDim' }),
    spacer(6),
    // The DOM `.tabs`: bare text tabs, the shelf on screen underlined in the accent.
    row(
      TABS.map((tab) =>
        button(tab.label, () => actions.setTab(tab.id), {
          variant: 'tab',
          selected: state.tab === tab.id,
          size: 14,
          paddingH: 14,
        }),
      ),
      // Wrapping, so a host too narrow for all five shelves flows the rest onto a second line
      // rather than cutting the last one at the edge.
      { gap: 2, align: 'start', justify: 'start', wrap: true },
    ),
    ...tabBody(state),
  ];

  const build = (viewportH: number): Widget =>
    panel(
      [
        scroll(panel(children, { padding: 0, gap: 7, bg: false, stroke: false }), viewportH),
        spacer(6),
        button(t('common.back'), actions.back, { variant: 'ghost', size: 15, stretch: true }),
      ],
      { padding: pad, gap: 6, bg: false, stroke: false },
    );

  // Two-pass layout, same discipline as the other screens.
  const probe = build(height);
  layoutWidget(probe, 0, 0, width, m);
  const scroller = (probe as { children: Widget[] }).children[0] as ScrollWidget;
  const overhead = probe.h - scroller.viewportH;
  const root = build(Math.max(120, height - overhead));
  layoutWidget(root, 0, 0, width, m);
  return root;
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

function tabBody(state: CodexState): Widget[] {
  switch (state.tab) {
    case 'upgrades':
      return upgradeGroups(state);
    case 'reactions':
      return REACTIONS.map((reaction) =>
        codexRow(sigil(`reaction:${reaction.id}`, reaction.color, 56), reaction.color, [
          entryHead(reactionName(reaction), reaction.en, null, rgba(reaction.color, 1)),
          // The recipe reads as one big tinted line (the DOM `.recipe`).
          label(reactionRecipe(reaction), {
            size: 18,
            weight: '800',
            colorOverride: rgba(reaction.color, 1),
          }),
          paragraph(reactionDesc(reaction), { size: 14, color: 'inkDim' }),
        ]),
      );
    case 'buffs':
      return [
        label(`POWER-UPS · ${t('codex.tabBuffs')} × ${BUFFS.length}`, {
          size: 12,
          color: 'accent',
          weight: '800',
          spacing: 3,
        }),
        ...BUFFS.map((def) =>
          codexRow(sigil(`buff:${def.id}`, buffColor(def.id), 56), 0x9fb0cf, [
            entryHead(
              buffName(def),
              def.code,
              def.duration > 0 ? t('codex.buffTimed', { n: def.duration }) : t('codex.buffInstant'),
              rgba(buffColor(def.id), 1),
            ),
            paragraph(buffDesc(def), { size: 13, color: 'inkDim' }),
          ]),
        ),
      ];
    case 'bosses':
      return bossGroups(state);
    case 'relics':
      return relicGroups(state);
    default:
      return rulesBody();
  }
}

/**
 * The 拾遗 tab: fragments grouped by their story line, the DOM dialog's order. An unowned
 * fragment shows only its locked shape — no title, no body, no count of what is missing.
 */
function relicGroups(state: CodexState): Widget[] {
  const widgets: Widget[] = [
    label(`RELICS · ${t('codex.tabRelics')} × ${state.relics.size}/${RELICS.length}`, {
      size: 12,
      color: 'accent',
      weight: '800',
      spacing: 3,
    }),
  ];
  for (const line of RELIC_LINES) {
    const relics = RELICS.filter((relic) => relic.line === line);
    const got = relics.filter((relic) => state.relics.has(relic.id)).length;
    widgets.push(
      label(`${t(`codex.relicLine.${line}`)} · ${got}/${relics.length}`, {
        size: 12,
        color: 'accent',
        weight: '800',
        spacing: 3,
      }),
    );
    for (const relic of relics) {
      const has = state.relics.has(relic.id);
      widgets.push(
        codexRow(sigil(`relic:${relic.id}`, 0xffd24a, 56), 0xffd24a, [
          entryHead(
            has ? relicTitle(relic.id) : '？？？',
            'RELIC',
            null,
            has ? 'rgba(255, 210, 74, 1)' : 'rgba(159, 176, 207, 0.6)',
          ),
          paragraph(has ? relicBody(relic.id) : t('codex.relicLocked'), {
            size: 14,
            color: 'inkDim',
            lineHeight: 1.6,
          }),
        ]),
      );
    }
  }
  return widgets;
}

/**
 * The Boss roster: character bosses by their campaign sector, then the lattice bosses the
 * endless mode cycles through. A Boss's row carries her own art in the leading column — the DOM
 * codex's `.codex-portrait` at canvas fidelity: her stage picture, 绯樱 laid out whole, a brick
 * body for the lattice bosses — until it loads, the procedural sigil stands in. The roster
 * derives itself from the registries (`tests/boss-codex.test.ts` guards it), so a new boss
 * needs only its `codex.bossDesc` copy.
 */
function bossGroups(state: CodexState): Widget[] {
  const widgets: Widget[] = [];
  let group: 'character' | 'lattice' | null = null;
  for (const entry of bossCodexEntries()) {
    if (entry.kind !== group) {
      group = entry.kind;
      widgets.push(
        label(t(entry.kind === 'character' ? 'codex.bossGroupCharacter' : 'codex.bossGroupLattice'), {
          size: 12,
          color: 'accent',
          weight: '800',
          spacing: 3,
        }),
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
        : sigil(`boss:${entry.id}`, entry.color, 56);
    widgets.push(
      codexRow(
        art,
        entry.color,
        [
          entryHead(bossCodexName(entry), bossCodexCode(entry), where, rgba(entry.color, 1)),
          label(bossCodexTitle(entry), { size: 12, color: 'inkFaint' }),
          paragraph(bossCodexDesc(entry), { size: 14, color: 'inkDim', lineHeight: 1.6 }),
        ],
        true,
      ),
    );
  }
  return widgets;
}

/**
 * The DOM `.codex-row`: a leading art column (a sigil, or a Boss's own portrait), the text
 * block beside it, and a 3px bar down the left edge in the row's rarity (group) colour over a
 * faintly lit panel. The column centres against the text, the way the DOM row does.
 */
function codexRow(art: Widget, bar: number, text: Widget[], center = false): Widget {
  return panel(
    [
      row([art, panel(text, { padding: 0, gap: 3, bg: false, stroke: false, stretch: true })], {
        gap: 14,
        // The Boss rows centre their tall portrait against the text (the DOM override);
        // the sigil rows keep the art at the top like the base grid.
        align: center ? 'center' : 'start',
      }),
    ],
    { padding: 12, gap: 0, bg: true, stroke: true, bar },
  );
}

/** Upgrades grouped by rarity, legendary side first — the DOM order. */
function upgradeGroups(state: CodexState): Widget[] {
  const groups: Widget[] = [];
  for (const rarity of [...RARITY_ORDER].reverse()) {
    const defs = UPGRADES.filter((def) => def.rarity === rarity);
    if (defs.length === 0) continue;
    const info = RARITY_INFO[rarity as Rarity];
    const tint = rgba(info.color, 1);
    groups.push(
      label(`${info.en} · ${rarityName(rarity)} × ${defs.length}`, {
        size: 12,
        colorOverride: tint,
        weight: '800',
        spacing: 3,
      }),
    );
    for (const def of defs) {
      const color = upgradeColor(def.tags, def.rarity);
      const requires = def.requires
        ? Object.entries(def.requires)
            .map(([id, min]) => `${upgradeNameById(id) ?? id} Lv${min}`)
            .join('、')
        : '';
      const undiscovered = !state.discovered.has(def.id);
      groups.push(
        codexRow(sigil(def.id, color, 56), info.color, [
          entryHead(
            upgradeName(def),
            def.code,
            def.maxLevel > 1 ? t('codex.maxLevel', { n: def.maxLevel }) : t('codex.unique'),
            tint,
          ),
          // `upgradeDescribe` is HTML for the DOM cards; the canvas draws plain text.
          paragraph(upgradeDescribe(def, 1).replace(/<[^>]+>/g, ''), {
            size: 14,
            color: undiscovered ? 'inkDim' : 'ink',
            lineHeight: 1.6,
          }),
          ...(requires
            ? [paragraph(t('codex.requires', { list: requires }), { size: 12, color: 'inkFaint' })]
            : []),
          row(
            [
              ...def.tags.map((tag) =>
                label(TAG_INFO[tag]?.name ?? tag, {
                  size: 11,
                  weight: '700',
                  colorOverride: rgba(color, 1),
                }),
              ),
              ...(undiscovered
                ? [label(t('codex.undiscovered'), { size: 11, weight: '700', color: 'inkFaint' })]
                : []),
            ],
            { gap: 8, align: 'start' },
          ),
        ]),
      );
    }
  }
  return groups;
}

/** Name headline + code + level note, the name tinted by the row colour. */
function entryHead(name: string, code: string, levelNote: string | null, tint: string): Widget {
  return row(
    [
      label(name, { size: 17, weight: '800', colorOverride: tint }),
      label(code, { size: 10, weight: '700', color: 'inkFaint', spacing: 2.5 }),
      ...(levelNote !== null
        ? [label(levelNote, { size: 10, weight: '700', color: 'inkFaint', spacing: 2.5 })]
        : []),
    ],
    { gap: 10, align: 'start', wrap: true },
  );
}

/** The how-to-play rules: heading + body pairs, straight from the shared i18n keys. */
function rulesBody(): Widget[] {
  const sections: [string, string][] = [
    [t('codex.ruleTarget'), t('codex.ruleTargetBody')],
    [t('codex.ruleCatch'), t('codex.ruleCatchBody')],
    [t('codex.ruleBullets'), t('codex.ruleBulletsBody')],
    [t('codex.ruleOverdrive'), t('codex.ruleOverdriveBody')],
    [t('codex.ruleBuild'), t('codex.ruleBuildBody', { n: UPGRADES.length })],
    [t('codex.ruleBuffs'), t('codex.ruleBuffsBody')],
    [t('codex.ruleCrystals'), t('codex.ruleCrystalsBody')],
  ];
  return sections.map(([heading, body]) =>
    panel(
      [
        label(heading, { size: 15, color: 'accent', weight: '700' }),
        // The rule bodies carry <b>/<em> for the DOM; the canvas draws plain text.
        paragraph(body.replace(/<[^>]+>/g, ''), { size: 14, color: 'inkDim', lineHeight: 1.6 }),
      ],
      { padding: 12, gap: 4, bg: true, stroke: true, bar: 0x27e0ff },
    ),
  );
}
