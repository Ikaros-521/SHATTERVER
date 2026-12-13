/**
 * The 星尘商店 as a widget tree: the DOM shop's dialog — a head with the wallet line, five
 * shelf tabs, one scroll body and the back button — at canvas fidelity.
 *
 * Covers the DOM shop's shelves — protocols, supplies (with carry and the one-run free trial),
 * companions (buy, carry into the party), skins (the theme sets, then the three part shelves with
 * their free stock cards and equip toggles) and progress (today's missions, the milestones, the
 * achievement ladders). One card builder plays every role the DOM's `shopItem` does; the verdicts
 * come from the caller. Pure view: all mutations live in `shopactions.ts`, the shell wires them.
 *
 * The DOM's theme try-on is not here: the mini-game package carries no theme scene to dress, so
 * the set cards have no art strip and no 预览 door.
 */

import { t } from '../../core/i18n';
import { ACHIEVEMENTS } from '../../game/economy/achievements';
import { chosenSkill, COMPANIONS, companionsAvailable, partySeats } from '../../game/companions';
import { dayKey } from '../../game/economy/coins';
import { DAILY_MISSION_REWARD, dailyMissionsFor } from '../../game/economy/dailies';
import { MILESTONES } from '../../game/economy/milestones';
import { PROTOCOLS, SLOT_GATES, SUPPLIES, slotLimit, supplyCost } from '../../game/economy/catalog';
import { CHAPTERS } from '../../game/levels/definitions';
import { SKINS, THEME_PARTS, applyBgSkin } from '../../render/skins';
import { THEME_FACTS, themePartId, themeRemainder, type ThemeId } from '../../render/themes/catalog';
import { THEME_PART_KINDS, type ThemePartKind } from '../../render/themes/ids';
import { companionSkillDesc, companionSkillName, starterDesc, starterName } from '../../i18n/content';
import { formatNumber } from '../../core/math';
import type { SaveData } from '../../core/storage';
import { mix, rgba } from '../../ui/canvas/theme';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  label,
  layoutWidget,
  meter,
  panel,
  paragraph,
  row,
  rule,
  sigil,
  spacer,
  type ButtonWidget,
  type Widget,
} from '../../ui/canvas/widgets';
import {
  backButton,
  dialogHead,
  dialogScreen,
  dialogPadX,
  dialogWidth,
  shelfTabs,
  type DialogFrame,
  type ShelfTab,
} from './frame';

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
  /** Carries a companion with one of her skills (the DOM's `setCompanionSkill`). */
  setCompanionSkill?(id: string, kind?: string): void;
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

const ACCENT = 0x27e0ff;
const GOLD = 0xffd24a;
const INK_DIM = 0x9fb0cf;
const INK_FAINT = 0x66779c;
/** The DOM `--line`: the accent at 26%. */
const LINE = rgba(ACCENT, 0.26);
/** `.shop-item`: the near-black glass in a hairline, 10px corners; the caller adds its 3px tinted edge. */
const CARD = { fill: 'rgba(10, 14, 24, 0.55)', stroke: LINE, strokeW: 1, radius: 10 };
/** `.shop-ms` / `.shop-daily`: the same card a shade thinner. */
const ROW_BOX = { fill: 'rgba(10, 14, 24, 0.5)', stroke: LINE, strokeW: 1, radius: 10 };
/** `.history-body`'s `padding-right`. */
const BODY_INSET = 8;
/** The glyph's side and its gap to the copy (`.shop-glyph`, the item's `gap`). */
const GLYPH = 40;
const ITEM_GAP = 14;
/** The `.shop-body`'s gap between whatever it stacks. */
const SHELF_GAP = 10;

/** What a card needs to know about the room it is laid out in. */
interface Env {
  /** The DOM's `max-width: 560px` query: items wrap their actions under the copy. */
  phone: boolean;
  /** A card's own width: the dialog less its padding and the body's inset. */
  cardW: number;
  m: TextMeasurer;
}

export function shopTree(
  save: SaveData,
  state: ShopState,
  cb: ShopCallbacks,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const env: Env = { phone: width <= 560, cardW: dialogWidth(width) - dialogPadX(width) * 2 - BODY_INSET, m };
  const tabs: ShelfTab[] = [
    { id: 'protocols', label: t('shop.tabProtocols') },
    { id: 'supplies', label: t('shop.tabSupplies') },
    { id: 'companions', label: t('shop.tabCompanions') },
    { id: 'skins', label: t('shop.tabSkins') },
    { id: 'progress', label: t('shop.tabProgress') },
  ];
  const head: Widget[] = [
    ...dialogHead('STARDUST SHOP', t('shop.title'), { sub: t('shop.sub'), viewportH: height }),
    // The wallet on its own line under the blurb (its 4px margin, a 1.5 line box), as the DOM
    // shop lays it out.
    spacer(4),
    label(t('shop.stardustLine', { n: formatNumber(save.economy.stardust) }), {
      size: 18,
      weight: '700',
      color: 'gold',
      lineHeight: 1.5,
    }),
    // `.dialog-head`'s 20px, then the tabs with their 14px.
    spacer(20),
    shelfTabs(tabs, state.tab, (id) => cb.setTab(id as ShopTab), env.cardW + BODY_INSET, m),
    spacer(14),
  ];
  const frame: DialogFrame = {
    head,
    headGap: 0,
    // The body column runs 8px short on the right, so its cards end where the DOM's do.
    body: panel(tabBody(save, state, cb, env), {
      padding: 0,
      bleed: -BODY_INSET,
      gap: 0,
      bg: false,
      stroke: false,
    }),
    foot: [backButton(t('common.back'), cb.back)],
  };
  return dialogScreen(frame, width, height, m);
}

/**
 * The body as a column of `[air above, part]` pairs: the shelf's 10px between cards, whatever
 * margin the DOM gives a heading. The leading empty pair lets the first part carry its own air.
 */
function shelf(...parts: [number, Widget][]): Widget[] {
  const out: Widget[] = [];
  for (const [before, part] of parts) {
    if (out.length > 0 && before > 0) out.push(spacer(before));
    out.push(part);
  }
  return out;
}

/** Every part at the shelf's own gap. */
function cards(list: Widget[]): [number, Widget][] {
  return list.map((part) => [SHELF_GAP, part] as [number, Widget]);
}

function tabBody(save: SaveData, state: ShopState, cb: ShopCallbacks, env: Env): Widget[] {
  switch (state.tab) {
    case 'protocols':
      return shelf(
        [0, spacer(0)],
        ...cards(
          PROTOCOLS.map((protocol) =>
            shopCard(
              save,
              {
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
              },
              env,
            ),
          ),
        ),
      );
    case 'supplies':
      return suppliesBody(save, cb, env);
    case 'companions':
      return companionsBody(save, cb, env);
    case 'skins':
      return skinsBody(save, cb, env);
    default:
      return progressBody(save);
  }
}

/** 1 once any campaign has been won on any tier; the seat and unlock gates read it. */
function campaignClears(save: SaveData): number {
  return Object.values(save.economy.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
}

// ───────────────────────────── the small parts ─────────────────────────────

/** The DOM `.btn` of the shop: 兑换 and its gold cost chip, 18px after the label; locked at 55% while unaffordable. */
function buyButton(text: string, price: number, affordable: boolean, onTap: () => void): ButtonWidget {
  return button(text, onTap, {
    variant: 'primary',
    size: 15,
    paddingH: 28,
    padV: 12,
    chip: { text: t('shop.stardustLine', { n: formatNumber(price) }), colorOverride: rgba(GOLD, 1) },
    chipGap: 18,
    disabled: !affordable,
    disabledOpacity: 0.55,
  });
}

/** The `.shop-wish` / `.shop-trial` link: dim words under a dotted rule, gold while on. */
function link(text: string, on: boolean, onTap: () => void): Widget {
  const colour = on ? GOLD : INK_DIM;
  return panel(
    [
      paragraph(text, { size: 12, weight: '400', colorOverride: rgba(colour, 1), lineHeight: 16 / 12 }),
      rule(colour, true, 1, 2, 1),
    ],
    { padding: 0, gap: 0, fit: true, maxWidth: 110, bg: false, stroke: false, onTap },
  );
}

/** The `.shop-owned` mark: faint words in a hairline pill. */
function ownedChip(text: string): Widget {
  return panel([label(text, { size: 12.5, weight: '400', color: 'inkFaint', lineHeight: 1.47 })], {
    paddingX: 10,
    paddingTop: 4,
    paddingBottom: 4,
    fit: true,
    bg: false,
    stroke: false,
    box: { stroke: LINE, strokeW: 1, pill: true },
  });
}

/** The `.shop-carry` / `.shop-equip` toggle: a gold outline pill, filled gold once on. */
function goldPill(text: string, on: boolean, onTap: () => void): ButtonWidget {
  return button(text, onTap, {
    variant: 'ghost',
    pill: true,
    size: 12,
    paddingH: 14,
    padV: 3,
    box: { fill: rgba(GOLD, on ? 1 : 0.08), stroke: rgba(GOLD, on ? 1 : 0.65), strokeW: 1, pill: true },
    textOverride: on ? '#04060f' : rgba(GOLD, 1),
  });
}

/** The `.shop-slot-note`: the slot weight a heavy supply states under its code, in a dashed gold pill. */
function slotNote(text: string): Widget {
  return panel([label(text, { size: 11.5, weight: '400', color: 'gold', lineHeight: 1.5 })], {
    paddingX: 9,
    paddingTop: 2,
    paddingBottom: 2,
    fit: true,
    bg: false,
    stroke: false,
    box: { stroke: rgba(GOLD, 0.6), strokeW: 1, pill: true, dash: 3 },
  });
}

/** The `.shop-gate`: a dashed pill that turns solid and bright once its condition is met. */
function gate(text: string, met: boolean): Widget {
  return panel([label(text, { size: 11.5, weight: '400', color: met ? 'ink' : 'inkDim', lineHeight: 1.5 })], {
    paddingX: 9,
    paddingTop: 2.5,
    paddingBottom: 2.5,
    fit: true,
    bg: false,
    stroke: false,
    box: { stroke: LINE, strokeW: 1, pill: true, ...(met ? {} : { dash: 3 }) },
  });
}

/** A theme part's 8px dot: hollow until it is owned, then lit in the theme's colour. */
function dot(colour: number, owned: boolean): Widget {
  return panel([], {
    paddingX: 4,
    paddingTop: 4,
    paddingBottom: 4,
    fit: true,
    bg: false,
    stroke: false,
    box: owned
      ? { fill: rgba(colour, 1), pill: true, glow: rgba(colour, 1), glowBlur: 8 }
      : { stroke: rgba(INK_FAINT, 1), strokeW: 1, pill: true },
  });
}

/** The `.shop-side` as a column against the right edge (the desktop row); its width is measured for the copy beside it. */
function sideColumn(side: Widget[], env: Env): { widget: Widget; w: number } {
  const column = panel(
    side.map((item) => row([spacer(0, { flex: true }), item], { gap: 0, align: 'center' })),
    { padding: 0, gap: 6, fit: true, bg: false, stroke: false },
  );
  // A throwaway row hands the column its content width (a lone panel would claim the offer).
  layoutWidget(row([column], { gap: 0 }), 0, 0, env.cardW, env.m);
  return { widget: column, w: column.w };
}

/** The `.shop-skin-head`: a small tracked heading over a part shelf. */
function skinHead(text: string): Widget {
  return panel(
    [label(text.toUpperCase(), { size: 12, color: 'inkDim', spacing: 12 * 0.12, lineHeight: 1.5 })],
    {
      padding: 0,
      paddingX: 4,
      bg: false,
      stroke: false,
    },
  );
}

/** The `.shop-progress-head` / `.shop-daily-head`: a title over its note. */
function headBlock(title: string, titleStyle: { size: number; weight: string }, note: string): Widget {
  return panel(
    [
      label(title, { ...titleStyle, lineHeight: 1.5 }),
      spacer(2),
      paragraph(note, { size: 12, color: 'inkFaint', lineHeight: 1.5 }),
    ],
    { padding: 0, gap: 0, bg: false, stroke: false },
  );
}

// ───────────────────────────── the catalog card ─────────────────────────────

interface CardSpec {
  id: string;
  tint: number;
  glyph: string;
  name: string;
  en: string;
  /** What the item does. Left out where `skills` says it line by line. */
  desc?: string;
  /**
   * A companion's skills, each its own block — the name over what it does. The chosen one is
   * outlined in her colour; an owned other one is chosen by a tap on its block.
   */
  skills?: { name: string; desc: string; chosen: boolean; pick?(): void }[];
  price: number;
  owned: boolean;
  ownedLabel?: string;
  /** Slot-cost line under the code; supplies and companions heavier than one seat say so up front. */
  slotNote?: string;
  /** False hides the wishlist link (skins have their own shelf, no nudge). */
  wishable?: boolean;
  onBuy(): void;
  onWish?(): void;
  onTrial?(): void;
  trialed?: boolean;
  onCarry?(): void;
  carried?: boolean;
  onEquip?(): void;
  equipped?: boolean;
  equipLabel?: string;
}

/** The `.shop-side`'s contents, in the DOM's order. */
function sideItems(save: SaveData, spec: CardSpec): Widget[] {
  const out: Widget[] = [];
  if (spec.owned) out.push(ownedChip(spec.ownedLabel ?? t('shop.owned')));
  else out.push(buyButton(t('shop.buy'), spec.price, save.economy.stardust >= spec.price, spec.onBuy));
  if (!spec.owned && spec.wishable !== false && spec.onWish) {
    const wished = save.economy.wishlist === spec.id;
    out.push(link(t(wished ? 'shop.wished' : 'shop.wish'), wished, spec.onWish));
  }
  if (spec.onTrial) {
    out.push(
      link(t(spec.trialed ? 'shop.supply.trialOn' : 'shop.supply.trial'), !!spec.trialed, spec.onTrial),
    );
  }
  if (spec.onCarry)
    out.push(goldPill(t(spec.carried ? 'shop.carried' : 'shop.carry'), !!spec.carried, spec.onCarry));
  if (spec.onEquip) out.push(goldPill(spec.equipLabel ?? t('shop.equip'), !!spec.equipped, spec.onEquip));
  return out;
}

/** The copy's unwrapped width: what decides whether it may stand beside the glyph. */
function copyWidth(spec: CardSpec, m: TextMeasurer): number {
  return Math.max(
    m.measure(spec.name, 16, '700'),
    m.measure(spec.en, 11) + Math.max(0, [...spec.en].length) * 11 * 0.14,
    spec.slotNote ? m.measure(spec.slotNote, 11.5) + 18 : 0,
    spec.desc ? m.measure(spec.desc, 13) : 0,
    ...(spec.skills ?? []).flatMap((skill) => [m.measure(skill.name, 13), m.measure(skill.desc, 12.5)]),
  );
}

/**
 * The `.shop-skills`: one block a skill. The chosen one is marked by a lit dot in her colour and
 * outlined; the rest carry a hollow dot, and a tappable one is a choice.
 */
function skillList(
  skills: NonNullable<CardSpec['skills']>,
  tint: number,
  fit: boolean,
  maxWidth?: number,
): Widget {
  return panel(
    skills.map((skill) =>
      panel(
        [
          row([dot(tint, skill.chosen), label(skill.name, { size: 13, weight: '700', lineHeight: 1.5 })], {
            gap: 7,
            align: 'center',
            justify: 'start',
          }),
          // Beside the glyph the copy is one line by construction; a label there keeps its own width.
          fit
            ? label(skill.desc, { size: 12.5, color: 'inkDim', lineHeight: 1.5 })
            : paragraph(skill.desc, { size: 12.5, color: 'inkDim', lineHeight: 1.5 }),
        ],
        {
          paddingX: 8,
          paddingTop: 5,
          paddingBottom: 6,
          bg: false,
          stroke: false,
          // The chosen one is outlined in her colour, a tappable one faintly: it reads as a choice.
          box: skill.chosen
            ? { stroke: rgba(tint, 1), strokeW: 1, radius: 8 }
            : skill.pick
              ? { stroke: 'rgba(255, 255, 255, 0.16)', strokeW: 1, radius: 8 }
              : undefined,
          ...(skill.pick ? { onTap: skill.pick } : {}),
        },
      ),
    ),
    { padding: 0, gap: 6, bg: false, stroke: false, ...(fit ? { fit: true, maxWidth } : {}) },
  );
}

/** The `.shop-body`: name, code, the slot note, the description — at its own width when `fit`. */
function copyBlock(spec: CardSpec, fit: boolean, maxWidth?: number): Widget {
  const body: Widget[] = [
    label(spec.name, { size: 16, weight: '700', lineHeight: 1.5 }),
    spacer(10),
    label(spec.en, { size: 11, color: 'inkFaint', spacing: 11 * 0.14, lineHeight: 1.5 }),
  ];
  if (spec.slotNote) body.push(spacer(13), slotNote(spec.slotNote));
  body.push(
    spacer(14),
    // Beside the glyph the copy is one line by construction; a label there keeps its own width.
    spec.skills
      ? skillList(spec.skills, spec.tint, fit, maxWidth)
      : fit
        ? label(spec.desc ?? '', { size: 13, color: 'inkDim', lineHeight: 1.5 })
        : paragraph(spec.desc ?? '', { size: 13, color: 'inkDim', lineHeight: 1.5 }),
  );
  return panel(body, {
    padding: 0,
    gap: 0,
    bg: false,
    stroke: false,
    ...(fit ? { fit: true, maxWidth } : {}),
  });
}

/** One catalog card, playing every role the DOM's `shopItem` does. */
function shopCard(save: SaveData, spec: CardSpec, env: Env): Widget {
  const box = { ...CARD, bar: rgba(spec.tint, 1) };
  // `.shop-item.owned`: the whole card at 82%.
  const opacity = spec.owned ? 0.82 : 1;
  const mark = sigil(spec.glyph, spec.tint, GLYPH);
  const side = sideItems(save, spec);
  if (env.phone) {
    // `flex-wrap: wrap`: the copy stands beside the glyph while its longest line fits there, and
    // drops under it otherwise; the actions always take a line of their own, flush right.
    const beside = GLYPH + ITEM_GAP + copyWidth(spec, env.m) <= env.cardW - 28;
    return panel(
      [
        beside
          ? row([mark, copyBlock(spec, true)], { gap: ITEM_GAP, align: 'center', justify: 'start' })
          : panel([mark, copyBlock(spec, false)], { padding: 0, gap: ITEM_GAP, bg: false, stroke: false }),
        row(side, { gap: 6, align: 'center', justify: 'end' }),
      ],
      { padding: 12, paddingLeft: 17, paddingRight: 15, gap: ITEM_GAP, box, opacity },
    );
  }
  // The desktop row: the glyph, the copy at its own width (wrapping only once the actions'
  // column leaves it no room), the actions in a column against the right edge.
  const actions = sideColumn(side, env);
  const room = Math.max(120, env.cardW - 28 - GLYPH - ITEM_GAP * 3 - actions.w);
  // One flat row: a nested row would size to its content and leave the actions hugging the copy.
  return panel(
    [
      row([mark, copyBlock(spec, true, room), spacer(0, { flex: true }), actions.widget], {
        gap: ITEM_GAP,
        align: 'center',
        justify: 'start',
      }),
    ],
    { padding: 12, paddingLeft: 17, paddingRight: 15, box, opacity },
  );
}

// ───────────────────────────── the shelves ─────────────────────────────

function suppliesBody(save: SaveData, cb: ShopCallbacks, env: Env): Widget[] {
  const econ = save.economy;
  const clears = campaignClears(save);
  const header = row(
    [
      label(
        t('shop.slots', { used: supplyCost(econ.loadout), limit: slotLimit(save.records.runs, clears) }),
        {
          size: 12.5,
          color: 'inkDim',
          lineHeight: 1.5,
        },
      ),
      ...SLOT_GATES.map((gateDef) =>
        gate(
          gateDef.kind === 'runs' ? t('shop.gateRuns', { n: gateDef.count }) : t('shop.gateClear'),
          (gateDef.kind === 'runs' ? save.records.runs : clears) >= gateDef.count,
        ),
      ),
    ],
    { gap: 8, align: 'center', wrap: true, justify: 'start' },
  );
  return shelf(
    [0, spacer(0)],
    [0, header],
    ...cards(
      SUPPLIES.map((supply) => {
        const owned = econ.supplies.includes(supply.id);
        const carried = econ.loadout.includes(supply.id);
        return shopCard(
          save,
          {
            id: supply.id,
            tint: GOLD,
            glyph: `supply:${supply.id}`,
            name: t(`shop.supply.${supply.id}.name`),
            en: supply.en,
            desc: t(`shop.supply.${supply.id}.desc`),
            // Anything heavier than one slot states its weight on the card: the counter alone
            // only jumps after carrying, which reads as a bug rather than a price.
            slotNote: supply.slots > 1 ? t('shop.slotCost', { n: supply.slots }) : undefined,
            price: supply.price,
            owned,
            ownedLabel: carried ? t('shop.carried') : t('shop.owned'),
            onBuy: () => cb.buySupply(supply.id),
            onWish: () => cb.toggleWishlist(supply.id),
            // An unowned supply can be tried free for one run; the mark rides on the trialed card.
            onTrial: owned ? undefined : () => cb.setTrial(supply.id),
            trialed: econ.trialSupply === supply.id,
            onCarry: owned ? () => cb.toggleLoadout(supply.id) : undefined,
            carried,
          },
          env,
        );
      }),
    ),
  );
}

/**
 * The companions' shelf: a companion is the player's once her own level has been cleared in any
 * run, or bought here by someone who cannot reach it — the card says which. Those carried toggle
 * in and out of the party, bounded by the earned seats (the DOM shelf, verdict-for-verdict).
 */
function companionsBody(save: SaveData, cb: ShopCallbacks, env: Env): Widget[] {
  const econ = save.economy;
  const clears = campaignClears(save);
  const available = companionsAvailable(econ.companions, save.records.bestCampaign, clears);
  const owned = new Set(available.map((one) => one.id));
  const limit = partySeats(econ.companions, save.records.bestCampaign, clears);
  const header = panel(
    [
      row(
        [
          label(t('shop.companion.seats', { used: econ.party.length, limit }), {
            size: 12.5,
            color: 'inkDim',
            lineHeight: 1.5,
          }),
          gate(t('shop.companion.gateCompanions'), available.length >= 3),
          gate(t('shop.gateClear'), clears >= 1),
        ],
        { gap: 8, align: 'center', wrap: true, justify: 'start' },
      ),
      // The `.shop-rule`: one line under the gates saying how the shared clock works.
      panel([paragraph(t('shop.companion.rule'), { size: 12, color: 'inkFaint', lineHeight: 1.5 })], {
        padding: 0,
        paddingTop: 4,
        bg: false,
        stroke: false,
      }),
    ],
    { padding: 0, gap: 8, bg: false, stroke: false },
  );
  const list = COMPANIONS.map((companion) => {
    const has = owned.has(companion.id);
    const carried = econ.party.includes(companion.id);
    const chosen = chosenSkill(companion.id, econ.partySkills);
    return shopCard(
      save,
      {
        id: companion.id,
        tint: companion.def.color,
        glyph: `companion:${companion.id}`,
        name: t(`characterBoss.${companion.id}.name`),
        en: t(`characterBoss.${companion.id}.code`),
        // The one skill reads as every card always did. Where she has several they are listed
        // block by block, the one she is carried with marked, and an owned one is chosen by a
        // tap on its block.
        ...(companion.skills.length > 1
          ? {
              skills: companion.skills.map((skill) => ({
                name: companionSkillName(companion.id, skill.kind),
                desc: companionSkillDesc(companion.id, skill.kind),
                chosen: skill.kind === chosen.kind,
                pick:
                  has && skill.kind !== chosen.kind && cb.setCompanionSkill
                    ? () => cb.setCompanionSkill?.(companion.id, skill.kind)
                    : undefined,
              })),
            }
          : {
              desc: `${companionSkillName(companion.id, chosen.kind)} · ${companionSkillDesc(companion.id, chosen.kind)}`,
            }),
        slotNote: has ? undefined : t('shop.companion.unlockNote', { n: companion.home }),
        price: companion.price,
        owned: has,
        ownedLabel: carried
          ? t('shop.carried')
          : econ.companions.includes(companion.id)
            ? t('shop.owned')
            : t('shop.companion.cleared'),
        onBuy: () => cb.buyCompanion(companion.id),
        onCarry: has ? () => cb.toggleParty(companion.id) : undefined,
        carried,
      },
      env,
    );
  });
  return shelf([0, spacer(0)], [0, header], ...cards(list));
}

/**
 * A whole theme on one card: which of its three parts the wallet holds, and the set's one door —
 * 兑换套装/补齐套装 while pieces are missing, 一键装备/套装已装备 once it is whole.
 */
function themeCard(save: SaveData, cb: ShopCallbacks, themeId: ThemeId, env: Env): Widget {
  const econ = save.economy;
  const facts = THEME_FACTS.find((theme) => theme.id === themeId)!;
  const primary = facts.colors.primary;
  const owned = (kind: ThemePartKind): boolean => econ.skins.includes(themePartId(themeId, kind));
  const missing = THEME_PART_KINDS.filter((kind) => !owned(kind));
  const complete = missing.length === 0;
  const worn =
    complete &&
    econ.skinPaddle === themePartId(themeId, 'paddle') &&
    econ.skinBall === themePartId(themeId, 'ball') &&
    econ.skinBg === themePartId(themeId, 'bg');
  const left = themeRemainder(econ.skins, themeId);
  const side: Widget[] = complete
    ? [
        ownedChip(t('shop.owned')),
        goldPill(t(worn ? 'shop.theme.worn' : 'shop.theme.wear'), worn, () =>
          cb.equipTheme(worn ? null : themeId),
        ),
      ]
    : // Nothing owned buys the set; something owned finishes it, for what is left of its price.
      [
        buyButton(
          t(missing.length < THEME_PART_KINDS.length ? 'shop.theme.complete' : 'shop.theme.buySet'),
          left,
          econ.stardust >= left,
          () => cb.buyTheme(themeId),
        ),
      ];
  // The copy keeps its own width on a desktop (capped at the room the actions leave); on a
  // phone it spans the card.
  const copy = (fit: boolean, maxWidth?: number): Widget =>
    panel(
      [
        label(t(`shop.theme.${themeId}.name`), { size: 16, weight: '700', lineHeight: 1.5 }),
        spacer(10),
        label(facts.en, { size: 11, color: 'inkFaint', spacing: 11 * 0.14, lineHeight: 1.5 }),
        spacer(14),
        paragraph(t(`shop.theme.${themeId}.desc`), { size: 13, color: 'inkDim', lineHeight: 1.5 }),
        spacer(8),
        row(
          THEME_PART_KINDS.map((kind) => {
            const has = owned(kind);
            return row(
              [
                dot(primary, has),
                label(t(`shop.theme.part.${kind}`), {
                  size: 12,
                  weight: '400',
                  colorOverride: rgba(has ? INK_DIM : INK_FAINT, 1),
                  lineHeight: 1.5,
                }),
              ],
              { gap: 6, align: 'center', justify: 'start' },
            );
          }),
          { gap: 16, align: 'center', justify: 'start' },
        ),
      ],
      { padding: 0, gap: 0, bg: false, stroke: false, ...(fit ? { fit: true, maxWidth } : {}) },
    );
  const box = {
    // The DOM's radial wash of the theme's colour out of the top corner, read as a 135° gradient.
    gradient: [rgba(mix(0x0a0e18, primary, 0.22), 0.64), 'rgba(10, 14, 24, 0.55)'] as [string, string],
    gradientDeg: 135,
    gradientStop: 0.62,
    // Worn as a whole set: the theme's own colour runs round the card.
    ...(worn ? { stroke: rgba(primary, 1), strokeW: 2 } : { stroke: LINE, strokeW: 1 }),
    radius: 10,
    bar: rgba(facts.colors.accent, 1),
  };
  // `.shop-theme`: 10px of padding, 10px between the copy and its actions.
  if (env.phone) {
    return panel([copy(false), row(side, { gap: 6, align: 'center', justify: 'end' })], {
      paddingY: 10,
      paddingLeft: 13,
      paddingRight: 15,
      gap: 10,
      box,
    });
  }
  const actions = sideColumn(side, env);
  const room = Math.max(120, env.cardW - 26 - actions.w - ITEM_GAP);
  return panel(
    [
      row([copy(true, room), spacer(0, { flex: true }), actions.widget], {
        gap: ITEM_GAP,
        align: 'center',
        justify: 'start',
      }),
    ],
    { paddingY: 10, paddingLeft: 13, paddingRight: 15, box },
  );
}

/** A part of a theme on its shelf: bought and worn exactly like a recolouring, drawn by its theme. */
function partCard(save: SaveData, cb: ShopCallbacks, part: (typeof THEME_PARTS)[number], env: Env): Widget {
  const econ = save.economy;
  const theme = THEME_FACTS.find((one) => one.id === part.theme)!;
  const owned = econ.skins.includes(part.id);
  const equipped =
    (part.kind === 'ball' && econ.skinBall === part.id) ||
    (part.kind === 'paddle' && econ.skinPaddle === part.id) ||
    (part.kind === 'bg' && econ.skinBg === part.id);
  return shopCard(
    save,
    {
      id: part.id,
      tint: theme.colors.accent,
      glyph: `skin:${part.id}`,
      name: t(`shop.skin.${part.id}.name`),
      en: part.en,
      desc: t(`shop.skin.${part.id}.desc`),
      price: part.price,
      owned,
      onBuy: () => cb.buySkin(part.id),
      wishable: false,
      // A background clears by being equipped again, as the backdrop theme does; paddle and ball
      // parts clear through their free 「原色」 card.
      onEquip: owned
        ? () =>
            part.kind === 'bg'
              ? cb.equipSkin(equipped ? null : part.id, 'bg')
              : cb.equipSkin(part.id, part.kind)
        : undefined,
      equipped,
      equipLabel:
        part.kind === 'bg'
          ? t(equipped ? 'shop.unequip' : 'shop.equip')
          : t(equipped ? 'shop.equipped' : 'shop.equip'),
    },
    env,
  );
}

/** A recolouring (a stock `SKINS` entry): bought and worn on its own slot. */
function skinCard(save: SaveData, cb: ShopCallbacks, skin: (typeof SKINS)[number], env: Env): Widget {
  const econ = save.economy;
  const owned = econ.skins.includes(skin.id);
  // Ball and paddle skins wear their glow; the backdrop theme previews itself on chapter one.
  const tint =
    skin.kind === 'bg' ? applyBgSkin(CHAPTERS[0]!.bg, CHAPTERS[0]!.accent, skin).accent : skin.colors.glow;
  const equipped =
    (skin.kind === 'ball' && econ.skinBall === skin.id) ||
    (skin.kind === 'paddle' && econ.skinPaddle === skin.id) ||
    (skin.kind === 'bg' && econ.skinBg === skin.id);
  return shopCard(
    save,
    {
      id: skin.id,
      tint,
      glyph: `skin:${skin.id}`,
      name: t(`shop.skin.${skin.id}.name`),
      en: skin.en,
      desc: t(`shop.skin.${skin.id}.desc`),
      price: skin.price,
      owned,
      onBuy: () => cb.buySkin(skin.id),
      wishable: false,
      // The theme has no stock card of its own, so equipping it again clears it; ball and
      // paddle looks clear through their free 「原色」 card instead.
      onEquip: owned
        ? () =>
            skin.kind === 'bg'
              ? cb.equipSkin(equipped ? null : skin.id, 'bg')
              : cb.equipSkin(skin.id, skin.kind)
        : undefined,
      equipped,
      equipLabel:
        skin.kind === 'bg'
          ? t(equipped ? 'shop.unequip' : 'shop.equip')
          : t(equipped ? 'shop.equipped' : 'shop.equip'),
    },
    env,
  );
}

/** The free 「原色」 card: always owned, it clears its slot's look. */
function classicCard(
  save: SaveData,
  cb: ShopCallbacks,
  id: string,
  kind: 'ball' | 'paddle',
  equipped: boolean,
  nameKey: string,
  descKey: string,
  env: Env,
): Widget {
  return shopCard(
    save,
    {
      id,
      tint: 0xe6faff,
      glyph: `skin:${id}`,
      name: t(nameKey),
      en: 'CLASSIC',
      desc: t(descKey),
      price: 0,
      owned: true,
      onBuy: () => undefined,
      onEquip: () => cb.equipSkin(null, kind),
      equipped,
      equipLabel: equipped ? t('shop.equipped') : t('shop.equip'),
    },
    env,
  );
}

/** The cosmetic shelf: themes first, each as one card, then the three part shelves with their stock cards. */
function skinsBody(save: SaveData, cb: ShopCallbacks, env: Env): Widget[] {
  const byKind = (kind: 'ball' | 'paddle' | 'bg'): Widget[] => [
    ...SKINS.filter((skin) => skin.kind === kind).map((skin) => skinCard(save, cb, skin, env)),
    ...THEME_PARTS.filter((part) => part.kind === kind).map((part) => partCard(save, cb, part, env)),
  ];
  // `.shop-skin-head`: 14px above it, 2px below — the card that follows adds the shelf's 10px.
  return shelf(
    [0, spacer(0)],
    [14, skinHead(t('shop.skinGroup.themes'))],
    ...THEME_FACTS.map(
      (theme, index) =>
        [index === 0 ? 12 : SHELF_GAP, themeCard(save, cb, theme.id, env)] as [number, Widget],
    ),
    [14, skinHead(t('shop.skinGroup.ball'))],
    [
      12,
      classicCard(
        save,
        cb,
        'classic',
        'ball',
        save.economy.skinBall === null,
        'shop.skin.classic.name',
        'shop.skin.classic.desc',
        env,
      ),
    ],
    ...cards(byKind('ball')),
    [14, skinHead(t('shop.skinGroup.paddle'))],
    [
      12,
      classicCard(
        save,
        cb,
        'classicPaddle',
        'paddle',
        save.economy.skinPaddle === null,
        'shop.skin.classicPaddle.name',
        'shop.skin.classicPaddle.desc',
        env,
      ),
    ],
    ...cards(byKind('paddle')),
    [14, skinHead(t('shop.skinGroup.bg'))],
    ...cards(byKind('bg')),
  );
}

// ───────────────────────────── progress ─────────────────────────────

/** The narrow column a row's ✓ stands in, whether or not it is there (the DOM keeps the space). */
function mark(done: boolean): Widget {
  return panel(
    [label(done ? '✓' : '', { size: 15, weight: '700', color: 'gold', align: 'center', lineHeight: 1.5 })],
    {
      padding: 0,
      fit: true,
      minWidth: 18,
      bg: false,
      stroke: false,
    },
  );
}

/** A `.shop-ms` row: the mark, the body, the reward flush right; the hairline turns gold once done. */
function progressRow(done: boolean, body: Widget[], reward: string): Widget {
  return panel(
    [
      row(
        [
          mark(done),
          panel(body, { padding: 0, gap: 0, bg: false, stroke: false, stretch: true }),
          label(reward, { size: 12.5, color: 'gold', align: 'right', lineHeight: 1.5 }),
        ],
        { gap: 12, align: 'center' },
      ),
    ],
    { padding: 9, paddingX: 12, box: { ...ROW_BOX, stroke: done ? rgba(GOLD, 1) : LINE } },
  );
}

/** Today's missions at the top, then the lifetime milestones, then the achievement ladders. */
function progressBody(save: SaveData): Widget[] {
  const econ = save.economy;
  const today = dayKey();
  const live = econ.daily.date === today;
  // The missions head sits 8px under the body's top with 18px under it; each mission keeps its
  // own 6px margin above the shelf's gap.
  const parts: [number, Widget][] = [
    [0, spacer(0)],
    [8, headBlock(t('shop.dailyTitle'), { size: 13.5, weight: '700' }, t('shop.dailyNote'))],
  ];
  dailyMissionsFor(today).forEach((mission, index) => {
    // The state is only written when a run settles, so the shop shows the fresh draw with zeroed
    // progress instead of yesterday's leftovers — the same read the DOM makes.
    const state = live ? econ.daily.missions.find((one) => one.id === mission.id) : undefined;
    const progress = Math.min(state?.progress ?? 0, mission.target);
    const done = state?.done ?? false;
    parts.push([
      index === 0 ? 18 : 16,
      progressRow(
        done,
        [
          label(t(`shop.daily.${mission.id}`, { n: `${progress}/${mission.target}` }), {
            size: 13.5,
            weight: '700',
            color: done ? 'gold' : 'ink',
            lineHeight: 1.5,
            ellipsize: true,
          }),
          spacer(5),
          meter([{ color: GOLD, share: 1 }], 4, progress / mission.target),
        ],
        t('shop.stardustLine', { n: DAILY_MISSION_REWARD }),
      ),
    ]);
  });
  parts.push([
    16,
    headBlock(
      t('shop.progressLine', { n: econ.milestones.length, total: MILESTONES.length }),
      { size: 15, weight: '400' },
      t('shop.progressNote'),
    ),
  ]);
  MILESTONES.forEach((milestone, index) => {
    const done = econ.milestones.includes(milestone.id);
    const [name, desc] = t(`shop.ms.${milestone.id}`).split('｜');
    parts.push([
      // The heading's own 4px margin, then the shelf's gap.
      index === 0 ? 14 : SHELF_GAP,
      progressRow(
        done,
        [
          label(name ?? milestone.id, { size: 13.5, weight: '700', lineHeight: 1.5 }),
          spacer(2),
          paragraph(desc ?? '', { size: 12, color: 'inkDim', lineHeight: 1.5 }),
        ],
        t('shop.stardustLine', { n: milestone.reward }),
      ),
    ]);
  });
  return shelf(...parts, ...achievementRows(save));
}

/**
 * The achievement ladders, below the milestones — the DOM progress tab's tail. A row shows where
 * the ladder stands and the next tier's line; tier numbers render from the def tables, so the
 * panel can never promise a payout the settlement would not make.
 */
function achievementRows(save: SaveData): [number, Widget][] {
  const econ = save.economy;
  const records = save.records;
  const completeCount = ACHIEVEMENTS.filter(
    (def) => (econ.achievements[def.id] ?? 0) >= def.tiers.length,
  ).length;
  const out: [number, Widget][] = [
    [
      SHELF_GAP,
      headBlock(
        t('shop.achTitle'),
        { size: 15, weight: '400' },
        t('shop.progressLine', { n: completeCount, total: ACHIEVEMENTS.length }),
      ),
    ],
  ];
  ACHIEVEMENTS.forEach((def, index) => {
    const reached = econ.achievements[def.id] ?? 0;
    const complete = reached >= def.tiers.length;
    const [name, desc] = t(`shop.ach.${def.id}`).split('｜');
    const next = complete ? null : def.tiers[reached];
    out.push([
      // The heading's own 4px margin, then the shelf's gap.
      index === 0 ? 14 : SHELF_GAP,
      progressRow(
        complete,
        [
          label(name ?? def.id, { size: 13.5, weight: '700', lineHeight: 1.5 }),
          spacer(2),
          paragraph(desc ?? '', { size: 12, color: 'inkDim', lineHeight: 1.5 }),
          spacer(2),
          paragraph(
            complete
              ? t('shop.achMaxed')
              : t('shop.achNext', { v: formatNumber(def.value(records, econ)), at: formatNumber(next!.at) }),
            { size: 12, color: 'inkFaint', lineHeight: 1.5 },
          ),
        ],
        complete ? '' : t('shop.stardustLine', { n: next!.reward }),
      ),
    ]);
  });
  return out;
}
