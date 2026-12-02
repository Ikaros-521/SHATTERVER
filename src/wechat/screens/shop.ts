/**
 * The 星尘商店 as a widget tree: five tabs over one scroll body.
 *
 * Covers the DOM shop's shelves — protocols, supplies (with carry + the one-run free trial),
 * companions (buy + carry into the party), skins (grouped, with the free stock cards and equip
 * toggles) and progress (today's missions, then milestones, then the achievement ladders) — at
 * canvas fidelity. One generic row builder plays every role the DOM's `shopItem` does; the
 * verdicts come from the caller. Pure view: all mutations live in `shopactions.ts`, the shell
 * wires them.
 */

import { t } from '../../core/i18n';
import { ACHIEVEMENTS } from '../../game/economy/achievements';
import { COMPANIONS, companionsAvailable, partySeats } from '../../game/companions';
import { dayKey } from '../../game/economy/coins';
import { DAILY_MISSION_REWARD, dailyMissionsFor } from '../../game/economy/dailies';
import { MILESTONES } from '../../game/economy/milestones';
import { PROTOCOLS, SLOT_GATES, SUPPLIES, slotLimit, supplyCost } from '../../game/economy/catalog';
import { CHAPTERS } from '../../game/levels/definitions';
import { SKINS, THEME_PARTS, applyBgSkin } from '../../render/skins';
import { THEME_FACTS, themePartId, themeRemainder, type ThemeId } from '../../render/themes/catalog';
import { THEME_PART_KINDS, type ThemePartKind } from '../../render/themes/ids';
import { starterDesc, starterName } from '../../i18n/content';
import { formatNumber } from '../../core/math';
import type { SaveData } from '../../core/storage';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  label,
  layoutWidget,
  panel,
  paragraph,
  row,
  scroll,
  sigil,
  spacer,
  type ScrollWidget,
  type Widget,
} from '../../ui/canvas/widgets';

export type ShopTab = 'protocols' | 'supplies' | 'companions' | 'skins' | 'progress';

export interface ShopState {
  tab: ShopTab;
}

export interface ShopCallbacks {
  back(): void;
  setTab(tab: ShopTab): void;
  buyProtocol(id: string): void;
  buySupply(id: string): void;
  /** Spends 星尘 on a companion still to be had (the DOM's `buyCompanion`). */
  buyCompanion(id: string): void;
  /** Carries a companion into the party, or takes her out (the DOM's `toggleParty`). */
  toggleParty(id: string): void;
  buySkin(id: string): void;
  /** Spends 星尘 on every part of a theme the wallet lacks (the DOM's `buyTheme`). */
  buyTheme(id: string): void;
  equipSkin(id: string | null, kind: 'ball' | 'paddle' | 'bg'): void;
  /** Wears a theme whole — or, with null, takes every theme off. */
  equipTheme(id: string | null): void;
  toggleWishlist(id: string): void;
  toggleLoadout(id: string): void;
  setTrial(id: string): void;
}

const TABS: { id: ShopTab; label: string }[] = [
  { id: 'protocols', label: t('shop.tabProtocols') },
  { id: 'supplies', label: t('shop.tabSupplies') },
  { id: 'companions', label: t('shop.tabCompanions') },
  { id: 'skins', label: t('shop.tabSkins') },
  { id: 'progress', label: t('shop.tabProgress') },
];

export function shopTree(
  save: SaveData,
  state: ShopState,
  cb: ShopCallbacks,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const pad = Math.max(16, Math.min(26, width * 0.045));
  const econ = save.economy;
  const children: Widget[] = [
    label('STARDUST SHOP', { size: 11, color: 'accent', weight: '700', alpha: 0.85 }),
    label(t('shop.title'), { size: 24, weight: '900' }),
    paragraph(t('shop.sub'), { size: 12, color: 'inkDim' }),
    // The wallet on its own line under the blurb, as the DOM shop lays it out.
    label(`✦ ${formatNumber(econ.stardust)}`, { size: 15, color: 'gold', weight: '900' }),
    spacer(4),
    // The DOM `.tabs`: bare text tabs, the shelf on screen underlined in the accent.
    row(
      TABS.map((tab) =>
        button(tab.label, () => cb.setTab(tab.id), {
          variant: 'tab',
          selected: state.tab === tab.id,
          size: 14,
          paddingH: 16,
        }),
      ),
      { gap: 2, align: 'start', justify: 'start', wrap: true },
    ),
    ...tabBody(save, state, cb),
  ];

  const build = (viewportH: number): Widget =>
    panel(
      [
        scroll(panel(children, { padding: 0, gap: 7, bg: false, stroke: false }), viewportH),
        spacer(6),
        button(t('common.back'), cb.back, { variant: 'ghost', size: 15, stretch: true }),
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

function tabBody(save: SaveData, state: ShopState, cb: ShopCallbacks): Widget[] {
  switch (state.tab) {
    case 'protocols':
      return PROTOCOLS.map((protocol) =>
        shopRow(save, {
          id: protocol.id,
          tint: protocol.color,
          // The protocol's own mark — the same sigil its starter card shows.
          glyph: `starter:${protocol.id}`,
          name: starterName(protocol),
          en: protocol.en,
          desc: starterDesc(protocol),
          price: protocol.price,
          owned: save.economy.protocols.includes(protocol.id),
          onBuy: () => cb.buyProtocol(protocol.id),
          onWish: () => cb.toggleWishlist(protocol.id),
        }),
      );
    case 'supplies':
      return suppliesBody(save, cb);
    case 'companions':
      return companionsBody(save, cb);
    case 'skins':
      return skinsBody(save, cb);
    default:
      return progressBody(save);
  }
}

/** 1 once any campaign has been won on any tier; the seat and unlock gates read it. */
function campaignClears(save: SaveData): number {
  return Object.values(save.economy.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
}

/**
 * The companions' shelf: a companion is the player's once her own level has been cleared in any
 * run, or bought here by someone who cannot reach it — the card says which. Those carried toggle
 * in and out of the party, bounded by the earned seats (the DOM shelf, verdict-for-verdict).
 */
function companionsBody(save: SaveData, cb: ShopCallbacks): Widget[] {
  const econ = save.economy;
  const clears = campaignClears(save);
  const available = companionsAvailable(econ.companions, save.records.bestCampaign, clears);
  const owned = new Set(available.map((one) => one.id));
  const limit = partySeats(econ.companions, save.records.bestCampaign, clears);
  const out: Widget[] = [
    label(t('shop.companion.seats', { used: econ.party.length, limit }), { size: 12, color: 'inkFaint' }),
    label(
      `${available.length >= 3 ? '✓ ' : ''}${t('shop.companion.gateCompanions')} · ${clears >= 1 ? '✓ ' : ''}${t('shop.gateClear')}`,
      { size: 11, color: available.length >= 3 && clears >= 1 ? 'accent' : 'inkFaint' },
    ),
    label(t('shop.companion.rule'), { size: 11, color: 'inkFaint' }),
    spacer(4),
  ];
  for (const companion of COMPANIONS) {
    const has = owned.has(companion.id);
    const carried = econ.party.includes(companion.id);
    const skill = t(`companion.${companion.id}.name`);
    out.push(
      shopRow(save, {
        id: companion.id,
        tint: companion.def.color,
        glyph: `companion:${companion.id}`,
        name: t(`characterBoss.${companion.id}.name`),
        en: t(`characterBoss.${companion.id}.code`),
        desc: `${skill} · ${t(`companion.${companion.id}.desc`)}`,
        slotNote: has ? undefined : t('shop.companion.unlockNote', { n: companion.home }),
        price: companion.price,
        owned: has,
        ownedNote: carried
          ? t('shop.carried')
          : econ.companions.includes(companion.id)
            ? t('shop.owned')
            : t('shop.companion.cleared'),
        onBuy: () => cb.buyCompanion(companion.id),
        onCarry: has ? () => cb.toggleParty(companion.id) : undefined,
        carried,
      }),
    );
  }
  return out;
}

function suppliesBody(save: SaveData, cb: ShopCallbacks): Widget[] {
  const econ = save.economy;
  const clears = Object.values(econ.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
  const limit = slotLimit(save.records.runs, clears);
  const out: Widget[] = [
    label(t('shop.slots', { used: supplyCost(econ.loadout), limit }), { size: 12, color: 'inkFaint' }),
  ];
  for (const gate of SLOT_GATES) {
    const value = gate.kind === 'runs' ? save.records.runs : clears;
    const met = value >= gate.count;
    out.push(
      label(
        `${met ? '✓ ' : ''}${gate.kind === 'runs' ? t('shop.gateRuns', { n: gate.count }) : t('shop.gateClear')}`,
        {
          size: 11,
          color: met ? 'accent' : 'inkFaint',
        },
      ),
    );
  }
  out.push(spacer(4));
  for (const supply of SUPPLIES) {
    const owned = econ.supplies.includes(supply.id);
    const carried = econ.loadout.includes(supply.id);
    out.push(
      shopRow(save, {
        id: supply.id,
        tint: 0xffd24a,
        glyph: `supply:${supply.id}`,
        name: t(`shop.supply.${supply.id}.name`),
        en: supply.en,
        desc: t(`shop.supply.${supply.id}.desc`),
        // Anything heavier than one slot states its weight on the card: the counter alone only
        // jumps after carrying, which reads as a bug rather than a price.
        slotNote: supply.slots > 1 ? t('shop.slotCost', { n: supply.slots }) : undefined,
        price: supply.price,
        owned,
        ownedNote: carried ? t('shop.carried') : t('shop.owned'),
        onBuy: () => cb.buySupply(supply.id),
        onWish: () => cb.toggleWishlist(supply.id),
        // An unowned supply can be tried free for one run; the mark rides on the trialed card.
        onTrial: owned ? undefined : () => cb.setTrial(supply.id),
        trialed: econ.trialSupply === supply.id,
        onCarry: owned ? () => cb.toggleLoadout(supply.id) : undefined,
        carried,
      }),
    );
  }
  return out;
}

function skinsBody(save: SaveData, cb: ShopCallbacks): Widget[] {
  const econ = save.economy;
  const out: Widget[] = [];
  const classicCard = (id: string, kind: 'ball' | 'paddle', nameKey: string, descKey: string): Widget =>
    shopRow(save, {
      id,
      tint: 0xe6faff,
      glyph: `skin:${id}`,
      name: t(nameKey),
      en: 'CLASSIC',
      desc: t(descKey),
      price: 0,
      owned: true,
      onBuy: () => undefined,
      equipped: kind === 'ball' ? econ.skinBall === null : econ.skinPaddle === null,
      onEquip: () => cb.equipSkin(null, kind),
    });
  // The theme shelf leads: one set card per theme, then the part rows inside their kind groups
  // (the DOM shop's order, minus its try-on preview).
  out.push(label(t('shop.skinGroup.themes'), { size: 14, color: 'accent', weight: '700' }));
  for (const theme of THEME_FACTS) out.push(themeCard(save, cb, theme.id));
  out.push(label(t('shop.skinGroup.ball'), { size: 14, color: 'accent', weight: '700' }));
  out.push(classicCard('classic', 'ball', 'shop.skin.classic.name', 'shop.skin.classic.desc'));
  out.push(...byKind(save, cb, 'ball'));
  out.push(label(t('shop.skinGroup.paddle'), { size: 14, color: 'accent', weight: '700' }));
  out.push(
    classicCard('classicPaddle', 'paddle', 'shop.skin.classicPaddle.name', 'shop.skin.classicPaddle.desc'),
  );
  out.push(...byKind(save, cb, 'paddle'));
  out.push(label(t('shop.skinGroup.bg'), { size: 14, color: 'accent', weight: '700' }));
  out.push(...byKind(save, cb, 'bg'));
  return out;
}

/**
 * A whole theme on one card: which of its three parts the wallet holds, and the set's one door —
 * 兑换套装/补齐套装 while pieces are missing, 一键装备/套装已装备 once it is whole.
 */
function themeCard(save: SaveData, cb: ShopCallbacks, themeId: ThemeId): Widget {
  const econ = save.economy;
  const owned = (kind: ThemePartKind): boolean => econ.skins.includes(themePartId(themeId, kind));
  const missing = THEME_PART_KINDS.filter((kind) => !owned(kind));
  const worn =
    owned('paddle') &&
    owned('ball') &&
    owned('bg') &&
    econ.skinPaddle === themePartId(themeId, 'paddle') &&
    econ.skinBall === themePartId(themeId, 'ball') &&
    econ.skinBg === themePartId(themeId, 'bg');
  const facts = THEME_FACTS.find((theme) => theme.id === themeId)!;
  // Nothing owned buys the set; something owned finishes it, for what is left of its price.
  const action =
    missing.length > 0
      ? button(
          `${t(begunLabel(missing.length))} · ✦ ${formatNumber(themeRemainder(econ.skins, themeId))}`,
          () => cb.buyTheme(themeId),
          {
            variant: econ.stardust >= themeRemainder(econ.skins, themeId) ? 'primary' : 'ghost',
            size: 13,
            stretch: true,
          },
        )
      : button(t(worn ? 'shop.theme.worn' : 'shop.theme.wear'), () => cb.equipTheme(worn ? null : themeId), {
          variant: worn ? 'ghost' : 'primary',
          size: 13,
          stretch: true,
        });
  const partChip = (kind: ThemePartKind): Widget =>
    label(`${owned(kind) ? '✓ ' : ''}${t(`shop.theme.part.${kind}`)}`, {
      size: 11,
      weight: owned(kind) ? '700' : '500',
      color: owned(kind) ? 'accent' : 'inkFaint',
    });
  return panel(
    [
      label(t(`shop.theme.${themeId}.name`), { size: 15, weight: '800' }),
      paragraph(t(`shop.theme.${themeId}.desc`), { size: 12, color: 'inkDim' }),
      row(THEME_PART_KINDS.map(partChip), { gap: 14, align: 'start' }),
      spacer(2),
      action,
    ],
    { padding: 12, gap: 5, bg: true, stroke: true, bar: facts.colors.accent },
  );
}

/** 补齐套装 once a part is held, 兑换套装 from scratch — the DOM shop's wording. */
function begunLabel(missingCount: number): string {
  return missingCount < THEME_PART_KINDS.length ? 'shop.theme.complete' : 'shop.theme.buySet';
}

function byKind(save: SaveData, cb: ShopCallbacks, kind: 'ball' | 'paddle' | 'bg'): Widget[] {
  const econ = save.economy;
  const out: Widget[] = [];
  SKINS.forEach((skin) => {
    if (skin.kind !== kind) return;
    const owned = econ.skins.includes(skin.id);
    // Ball and paddle skins wear their glow; the backdrop theme previews itself on chapter one.
    const tint =
      skin.kind === 'bg' ? applyBgSkin(CHAPTERS[0]!.bg, CHAPTERS[0]!.accent, skin).accent : skin.colors.glow;
    const equipped =
      (skin.kind === 'ball' && econ.skinBall === skin.id) ||
      (skin.kind === 'paddle' && econ.skinPaddle === skin.id) ||
      (skin.kind === 'bg' && econ.skinBg === skin.id);
    out.push(
      shopRow(save, {
        id: skin.id,
        tint,
        glyph: `skin:${skin.id}`,
        name: t(`shop.skin.${skin.id}.name`),
        en: skin.en,
        desc: t(`shop.skin.${skin.id}.desc`),
        price: skin.price,
        owned,
        onBuy: () => cb.buySkin(skin.id),
        // The theme has no stock card of its own, so equipping it again clears it; ball and
        // paddle looks clear through their free 「原色」 card instead.
        onEquip: owned
          ? () =>
              skin.kind === 'bg'
                ? cb.equipSkin(equipped ? null : skin.id, 'bg')
                : cb.equipSkin(skin.id, skin.kind)
          : undefined,
        equipped,
      }),
    );
  });
  // A theme's parts share the shelf: bought and equipped as skins, drawn by the theme layer.
  for (const part of THEME_PARTS) {
    if (part.kind !== kind) continue;
    const owned = econ.skins.includes(part.id);
    const equipped =
      (part.kind === 'ball' && econ.skinBall === part.id) ||
      (part.kind === 'paddle' && econ.skinPaddle === part.id) ||
      (part.kind === 'bg' && econ.skinBg === part.id);
    const theme = THEME_FACTS.find((one) => one.id === part.theme)!;
    out.push(
      shopRow(save, {
        id: part.id,
        tint: theme.colors.accent,
        glyph: `skin:${part.id}`,
        name: t(`shop.skin.${part.id}.name`),
        en: part.en,
        desc: t(`shop.skin.${part.id}.desc`),
        price: part.price,
        owned,
        onBuy: () => cb.buySkin(part.id),
        // Equipping it again clears the slot; ball and paddle looks clear through 「原色」 too.
        onEquip: owned
          ? () =>
              part.kind === 'bg'
                ? cb.equipSkin(equipped ? null : part.id, 'bg')
                : cb.equipSkin(part.id, part.kind)
          : undefined,
        equipped,
      }),
    );
  }
  return out;
}

/** Today's missions at the top, then the lifetime milestones. */
function progressBody(save: SaveData): Widget[] {
  const econ = save.economy;
  const today = dayKey();
  const live = econ.daily.date === today;
  const out: Widget[] = [
    label(t('shop.dailyTitle'), { size: 14, color: 'accent', weight: '700' }),
    label(t('shop.dailyNote'), { size: 11, color: 'inkFaint' }),
  ];
  for (const mission of dailyMissionsFor(today)) {
    const state = live ? econ.daily.missions.find((m) => m.id === mission.id) : undefined;
    const progress = Math.min(state?.progress ?? 0, mission.target);
    const done = state?.done ?? false;
    out.push(
      panel(
        [
          row(
            [
              label(done ? '✓' : '', { size: 16, color: 'accent', weight: '900' }),
              label(t(`shop.daily.${mission.id}`, { n: `${progress}/${mission.target}` }), {
                size: 13,
                color: 'inkDim',
              }),
              label(`✦ ${DAILY_MISSION_REWARD}`, { size: 12, color: 'gold', align: 'right' }),
            ],
            { gap: 10, align: 'start' },
          ),
          // Progress bar: track with a fill at the row's width.
          panel([spacer(0)], { padding: 0, gap: 0, bg: false, stroke: false, stretch: true }),
        ],
        { padding: 10, gap: 3, bg: done, stroke: false },
      ),
    );
  }
  out.push(spacer(6));
  out.push(
    label(t('shop.progressLine', { n: econ.milestones.length, total: MILESTONES.length }), {
      size: 14,
      color: 'accent',
      weight: '700',
    }),
  );
  out.push(label(t('shop.progressNote'), { size: 11, color: 'inkFaint' }));
  for (const milestone of MILESTONES) {
    const done = econ.milestones.includes(milestone.id);
    const [name, desc] = t(`shop.ms.${milestone.id}`).split('｜');
    out.push(
      panel(
        [
          row(
            [
              label(done ? '✓' : '', { size: 16, color: 'accent', weight: '900' }),
              label(name ?? milestone.id, { size: 14, weight: '700' }),
              label(`✦ ${milestone.reward}`, { size: 12, color: 'gold', align: 'right' }),
            ],
            { gap: 10, align: 'start' },
          ),
          paragraph(desc ?? '', { size: 12, color: 'inkFaint' }),
        ],
        { padding: 10, gap: 2, bg: done, stroke: false },
      ),
    );
  }
  return [...out, ...achievementRows(save)];
}

/**
 * The achievement ladders, below the milestones — the DOM progress tab's tail. A row shows where
 * the ladder stands and the next tier's line; tier numbers render from the def tables, so the
 * panel can never promise a payout the settlement would not make.
 */
function achievementRows(save: SaveData): Widget[] {
  const econ = save.economy;
  const records = save.records;
  const completeCount = ACHIEVEMENTS.filter(
    (def) => (econ.achievements[def.id] ?? 0) >= def.tiers.length,
  ).length;
  const out: Widget[] = [
    spacer(6),
    label(t('shop.achTitle'), { size: 14, color: 'accent', weight: '700' }),
    label(t('shop.progressLine', { n: completeCount, total: ACHIEVEMENTS.length }), {
      size: 11,
      color: 'inkFaint',
    }),
  ];
  for (const def of ACHIEVEMENTS) {
    const reached = econ.achievements[def.id] ?? 0;
    const complete = reached >= def.tiers.length;
    const [name, desc] = t(`shop.ach.${def.id}`).split('｜');
    const next = complete ? null : def.tiers[reached];
    out.push(
      panel(
        [
          row(
            [
              label(complete ? '✓' : '', { size: 16, color: 'accent', weight: '900' }),
              label(name ?? def.id, { size: 14, weight: '700' }),
              label(complete ? '' : `✦ ${next!.reward}`, { size: 12, color: 'gold', align: 'right' }),
            ],
            { gap: 10, align: 'start' },
          ),
          paragraph(desc ?? '', { size: 12, color: 'inkFaint' }),
          paragraph(
            complete
              ? t('shop.achMaxed')
              : t('shop.achNext', {
                  v: formatNumber(def.value(records, econ)),
                  at: formatNumber(next!.at),
                }),
            { size: 11, color: 'inkFaint' },
          ),
        ],
        { padding: 10, gap: 2, bg: complete, stroke: false },
      ),
    );
  }
  return out;
}

/** One catalog row, playing every role the DOM's `shopItem` does. */
function shopRow(
  save: SaveData,
  opts: {
    id: string;
    tint: number;
    name: string;
    en: string;
    desc: string;
    price: number;
    owned: boolean;
    ownedNote?: string;
    /** Slot-cost line under the code; supplies and companions heavier than one seat say so up front. */
    slotNote?: string;
    onBuy: () => void;
    onWish?: () => void;
    onTrial?: () => void;
    trialed?: boolean;
    onCarry?: () => void;
    carried?: boolean;
    onEquip?: () => void;
    equipped?: boolean;
    /** The sigil's identity; defaults to a shop glyph of `id`. */
    glyph?: string;
  },
): Widget {
  const affordable = save.economy.stardust >= opts.price;
  const wished = save.economy.wishlist === opts.id;
  // The DOM's bare text links under the buy button (wish / carry / trial / equip). Carry and
  // equip are the DOM's gold buttons now: a gold outline until on, gold fill once it is.
  const links: Widget[] = [];
  const link = (text: string, onTap: () => void, on = false): Widget =>
    button(text, onTap, { variant: 'tab', selected: on, size: 12, paddingH: 8 });
  const gold = (text: string, onTap: () => void, on: boolean): Widget =>
    button(text, onTap, {
      variant: on ? 'primary' : 'ghost',
      size: 12,
      paddingH: 10,
      strokeOverride: '#ffd24a',
    });
  if (opts.owned) {
    links.push(link(opts.ownedNote ?? t('shop.owned'), () => undefined, true));
  } else if (opts.onWish) {
    links.push(link(t(wished ? 'shop.wished' : 'shop.wish'), opts.onWish, wished));
  }
  if (opts.onTrial) {
    links.push(
      link(t(opts.trialed ? 'shop.supply.trialOn' : 'shop.supply.trial'), opts.onTrial, !!opts.trialed),
    );
  }
  if (opts.onCarry) {
    links.push(gold(t(opts.carried ? 'shop.carried' : 'shop.carry'), opts.onCarry, !!opts.carried));
  }
  if (opts.onEquip) {
    links.push(gold(t(opts.equipped ? 'shop.equipped' : 'shop.equip'), opts.onEquip, !!opts.equipped));
  }
  const body: Widget[] = [
    label(opts.name, { size: 16, weight: '700' }),
    label(opts.en, { size: 11, color: 'inkFaint', weight: '700', spacing: 1.5 }),
    ...(opts.slotNote ? [label(opts.slotNote, { size: 11, color: 'gold', weight: '700' })] : []),
    paragraph(opts.desc, { size: 13, color: 'inkDim', lineHeight: 1.5 }),
  ];
  // The DOM row: a 40px glyph, the text block, and the buy button at the far right — the glyph
  // and the button centred against the text; on a phone the actions wrap to their own
  // right-aligned line under everything.
  const head: Widget[] = [
    row(
      [
        sigil(opts.glyph ?? `shop:${opts.id}`, opts.tint, 40),
        panel(body, { padding: 0, gap: 2, bg: false, stroke: false, stretch: true }),
        ...(opts.owned
          ? []
          : [
              button(t('shop.buy'), opts.onBuy, {
                variant: affordable ? 'primary' : 'ghost',
                size: 13,
                paddingH: 12,
                sub: `✦ ${formatNumber(opts.price)}`,
                disabled: !affordable,
              }),
            ]),
      ],
      { gap: 12, align: 'center' },
    ),
  ];
  if (links.length > 0) head.push(row(links, { gap: 2, align: 'center', justify: 'end' }));
  return panel(head, {
    padding: 12,
    gap: 0,
    bg: true,
    stroke: true,
    bar: opts.tint,
  });
}
