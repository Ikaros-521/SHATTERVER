/**
 * The draft screen (选择一项强化) as a widget tree.
 *
 * The DOM phone draft's anatomy, at canvas fidelity: header with the crystal balance at the
 * right, full-width rarity-tinted card rows (sigil left; rarity line with the ban pill at its
 * right, name, rule text, level jump under), the build strip folded behind the footer's 「丢弃」
 * pill, and the reroll(primary)/skip(ghost) pair. Cards show the upgrade name over its rarity,
 * the rule text at the next level, and the level jump (or NEW) as the trailing note; the rarity
 * tint colours the card's stroke, its wash and the rarity line. Pure view: the shell owns the
 * session and rebuilds this tree after every pick/reroll/skip.
 */

import { t } from '../../core/i18n';
import { formatNumber } from '../../core/math';
import type { SectorReward } from '../../game/session';
import type { UpgradeDef } from '../../game/upgrades/types';
import { RARITY_INFO, upgradeColor } from '../../game/upgrades/present';
import { UPGRADE_MAP } from '../../game/upgrades/defs';
import { rarityName, upgradeDescribe, upgradeName } from '../../i18n/content';
import { rgba } from '../../ui/canvas/theme';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  label,
  layoutWidget,
  panel,
  paragraph,
  row,
  sigil,
  scroll,
  spacer,
  type ScrollWidget,
  type Widget,
} from '../../ui/canvas/widgets';

export interface DraftModel {
  /** `intro` marks the head-start draft shown before sector one opens. */
  intro: boolean;
  /** The cleared sector's display code (`1-4`); empty on the intro draft. */
  code: string;
  options: UpgradeDef[];
  /** Levels of each option in the run so far, option-index-aligned. */
  levels: number[];
  crystals: number;
  rerollCost: number;
  skipReward: number;
  /** The bonus a wave sector's clear granted, on each of the drafts it paid for; absent otherwise. */
  reward?: SectorReward | null;
  /** What banning each option costs right now, option-index-aligned. */
  banCosts: number[];
  /** The option with an open ban confirm (its pill shows the confirm pair), or null. */
  armedBan: string | null;
  /** The run's owned upgrades (id + level), acquisition order — the draft's build strip. */
  build: { id: string; level: number }[];
  /** The owned upgrade with an open discard confirm, or null. */
  armedDiscard: string | null;
  /** True while the build strip stands open (the DOM phone's quick-fold state). */
  buildOpen: boolean;
}

export interface DraftActions {
  pick(id: string): void;
  reroll(): void;
  skip(): void;
  /** Opens (id) or closes (null) the ban confirm over one offered card. */
  banArm(id: string | null): void;
  /** Confirms the ban: pays the cost and drops the card off this run's pool. */
  ban(id: string): void;
  /** Opens (id) or closes (null) the discard confirm over one owned upgrade. */
  discardArm(id: string | null): void;
  /** Confirms the discard: the upgrade drops one level (or leaves at its last). */
  discard(id: string): void;
  /** Folds the build strip open or shut (the footer's 「丢弃」 pill). */
  toggleBuild(): void;
}

/**
 * `upgradeDescribe` is HTML for the DOM cards (`<b>` around changed numbers); canvas draws raw
 * text, so the tags come off and only their contents stay.
 */
function stripMarkup(text: string): string {
  return text.replace(/<[^>]+>/g, '');
}

export function draftTree(
  model: DraftModel,
  actions: DraftActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const pad = Math.max(16, Math.min(26, width * 0.045));
  const reward = model.intro ? null : (model.reward ?? null);

  const children: Widget[] = [
    // The DOM `.draft-head`: eyebrow + title on the left, the crystal balance big at the right.
    row(
      [
        panel(
          [
            label(
              model.intro
                ? t('shop.headstartEyebrow')
                : reward
                  ? t('draft.rewardEyebrow', { code: model.code, n: reward.pick, total: reward.picks })
                  : t('draft.eyebrow', { code: model.code }),
              { size: 11, color: 'accent', weight: '700', alpha: 0.85, spacing: 3.7 },
            ),
            label(t('draft.title'), { size: 26, weight: '900' }),
          ],
          { padding: 0, gap: 4, bg: false, stroke: false, fit: true },
        ),
        spacer(0, { flex: true }),
        label(`◆ ${formatNumber(model.crystals)}`, { size: 20, color: 'gold', weight: '800' }),
      ],
      { gap: 12, align: 'center' },
    ),
  ];
  // What the sector's clear paid, on one line: the canvas answer to the DOM draft's reward chips.
  if (reward) {
    const parts = [t('draft.rewardCrystals', { n: formatNumber(reward.crystals) })];
    if (reward.shield > 0) parts.push(t('draft.rewardShield', { n: reward.shield }));
    parts.push(t('draft.rewardPicks', { n: reward.picks }));
    children.push(label(`${t('draft.rewardTitle')} · ${parts.join(' · ')}`, { size: 12, color: 'gold' }));
  }
  children.push(spacer(6));

  model.options.forEach((def, index) => {
    const level = model.levels[index] ?? 0;
    const next = level + 1;
    const rarity = RARITY_INFO[def.rarity];
    const tint = rgba(rarity.color, 1);
    const levelText =
      level === 0
        ? t('draft.newUpgrade')
        : next >= def.maxLevel
          ? `Lv ${level} → ${next} · ${t('draft.maxed')}`
          : `Lv ${level} → ${next}`;
    // The ban corner: its price at rest, the confirm pair once asked. Locked when the crystals
    // cannot cover it or this is the table's last card — a table banned empty has nowhere to pick.
    const banCost = model.banCosts[index] ?? 0;
    const banLocked = model.crystals < banCost || model.options.length <= 1;
    const armed = model.armedBan === def.id;
    const banCorner: Widget = armed
      ? row(
          [
            button(`${t('draft.banConfirm')} ◆${banCost}`, () => actions.ban(def.id), {
              size: 11,
              variant: 'danger',
              paddingH: 10,
            }),
            button(t('draft.banCancel'), () => actions.banArm(null), {
              size: 11,
              variant: 'ghost',
              paddingH: 10,
            }),
          ],
          { gap: 6, align: 'start' },
        )
      : button(`${t('draft.ban')} ◆${banCost}`, () => actions.banArm(def.id), {
          size: 11,
          variant: 'ghost',
          paddingH: 10,
          disabled: banLocked,
        });

    // The DOM phone draft card: a rarity-tinted card, the sigil in a leading column, and beside
    // it the rarity line — the ban pill at its right, exactly where the DOM's corner pill sits —
    // then the name, the rule text and the level jump. The whole card picks; the ban pill is the
    // deeper tap target, so a press on it bans and never falls through to the pick.
    children.push(
      panel(
        [
          row(
            [
              sigil(def.id, upgradeColor(def.tags, def.rarity), 76),
              panel(
                [
                  row(
                    [
                      label(`${rarityName(def.rarity)} · ${rarity.en}`, {
                        size: 10,
                        weight: '800',
                        colorOverride: tint,
                        spacing: 2,
                      }),
                      spacer(0, { flex: true }),
                      banCorner,
                    ],
                    { gap: 8, align: 'start' },
                  ),
                  label(upgradeName(def), { size: 21, weight: '800', spacing: 1 }),
                  paragraph(stripMarkup(upgradeDescribe(def, next)), {
                    size: 13,
                    color: 'ink',
                    lineHeight: 1.55,
                  }),
                  label(levelText, {
                    size: 12,
                    weight: '800',
                    color: 'inkDim',
                    colorOverride: level === 0 ? '#7dffe0' : undefined,
                    spacing: 1,
                  }),
                ],
                { padding: 0, gap: 5, bg: false, stroke: false, stretch: true },
              ),
            ],
            { gap: 12, align: 'center' },
          ),
        ],
        {
          padding: 14,
          gap: 6,
          card: rarity.color,
          onTap: () => actions.pick(def.id),
        },
      ),
    );
  });

  // The build strip, folded by default like the DOM phone's (`quick-closed`): the footer's
  // 「丢弃」 pill unfolds it. Open, it is one small tile per owned upgrade (a tap arms the
  // discard confirm — a second tap on the same tile drops a level) under its confirm question.
  if (model.buildOpen && model.build.length > 0) {
    const disc = model.armedDiscard;
    const held = disc ? (model.build.find((entry) => entry.id === disc)?.level ?? 0) : 0;
    const tiles = model.build.map((entry) => {
      const def = UPGRADE_MAP[entry.id];
      const armed = disc === entry.id;
      return button(def ? upgradeName(def) : entry.id, () => actions.discardArm(armed ? null : entry.id), {
        size: 11,
        variant: armed ? 'danger' : 'ghost',
        paddingH: 8,
        sub: `Lv${entry.level}`,
        // No stretch: stretched cells never wrap (the row layout's rule), so a long build
        // crushed every tile onto one line. Natural widths flow onto further lines instead.
      });
    });
    children.push(row(tiles, { gap: 6, align: 'start', wrap: true }));
    if (disc) {
      const next = held - 1;
      const leaves = model.options.filter((option) => (option.requires?.[disc] ?? 0) > next);
      const name = disc && UPGRADE_MAP[disc] ? upgradeName(UPGRADE_MAP[disc]) : disc;
      const askText =
        held <= 1 ? t('draft.discardAsk', { name }) : t('draft.discardAskLower', { name, lv: held, next });
      const depsText =
        leaves.length > 0
          ? t('draft.discardAskDeps', { deps: leaves.map((option) => upgradeName(option)).join('、') })
          : '';
      children.push(
        panel(
          [
            paragraph(`${askText}${depsText}`, { size: 12, color: 'inkDim' }),
            row(
              [
                button(t('draft.discardConfirm'), () => actions.discard(disc), {
                  size: 11,
                  variant: 'danger',
                  paddingH: 10,
                  stretch: true,
                }),
                button(t('draft.discardCancel'), () => actions.discardArm(null), {
                  size: 11,
                  variant: 'ghost',
                  paddingH: 10,
                  stretch: true,
                }),
              ],
              { gap: 8, align: 'start' },
            ),
          ],
          { padding: 8, gap: 4, bg: false, stroke: false },
        ),
      );
    }
  }

  const build = (viewportH: number): Widget => {
    const list = panel(children, { padding: 0, gap: 10, bg: false, stroke: false });
    const body = scroll(list, viewportH);
    // The DOM `.draft-foot`: the phone's 丢弃 fold pill, then the reroll(primary)/skip(ghost)
    // pair with their crystal chips as the second line.
    const foot = row(
      [
        ...(model.build.length > 0
          ? [
              button(`${t('draft.buildToggle')} ${model.build.length}`, () => actions.toggleBuild(), {
                variant: 'ghost',
                size: 12,
                paddingH: 12,
              }),
              spacer(0, { flex: true }),
            ]
          : []),
        button(t('draft.reroll'), actions.reroll, {
          variant: 'primary',
          size: 15,
          paddingH: 22,
          sub: `◆ ${model.rerollCost}`,
          disabled: model.crystals < model.rerollCost,
          stretch: true,
        }),
        button(t('draft.skip'), actions.skip, {
          variant: 'ghost',
          size: 15,
          paddingH: 22,
          sub: `+◆ ${model.skipReward}`,
          stretch: true,
        }),
      ],
      { gap: 10, align: 'start' },
    );
    return panel([body, spacer(8), foot], { padding: pad, gap: 6, bg: false, stroke: false });
  };

  // Two-pass layout, same discipline as the other screens.
  const probe = build(height);
  layoutWidget(probe, 0, 0, width, m);
  const probeScroller = (probe as { children: Widget[] }).children[0] as ScrollWidget;
  const overhead = probe.h - probeScroller.viewportH;
  const root = build(Math.max(120, height - overhead));
  layoutWidget(root, 0, 0, width, m);
  return root;
}
