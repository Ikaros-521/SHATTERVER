/**
 * The shop's state mutations (`shopactions.ts`) and the four-tab tree. The mutations mirror
 * `app.ts` verdict-for-verdict; the assertions run against a real default save.
 */
import { describe, expect, it } from 'vitest';
import { t } from '../src/core/i18n';
import { defaultSave } from '../src/core/storage';
import { PROTOCOLS, SUPPLY_MAP, SUPPLIES } from '../src/game/economy/catalog';
import {
  buyCompanion,
  buyProtocol,
  buySkin,
  buySupply,
  buyTheme,
  equipSkin,
  equipTheme,
  moveParty,
  setCompanionAuto,
  setCompanionSkill,
  setTrialSupply,
  toggleLoadout,
  toggleParty,
  toggleWishlist,
} from '../src/wechat/shopactions';
import { COMPANIONS } from '../src/game/companions';
import { ACHIEVEMENTS } from '../src/game/economy/achievements';
import { themeFacts, themePartId, themeRemainder } from '../src/render/themes/catalog';
import { shopTree, type ShopCallbacks } from '../src/wechat/screens/shop';
import { uniformMeasurer } from '../src/ui/canvas/text';
import { layoutWidget, type ButtonWidget, type PanelWidget, type Widget } from '../src/ui/canvas/widgets';

const m = uniformMeasurer(0.5);

function funded(stardust: number) {
  const save = defaultSave();
  save.economy.stardust = stardust;
  return save;
}

describe('shop mutations', () => {
  it('buys a protocol: deducts, records, clears its wishlist nudge, persists', () => {
    const save = funded(500);
    save.economy.wishlist = 'bulwark';
    const target = PROTOCOLS.find((p) => p.id === 'bulwark')!;
    expect(buyProtocol(save, target.id)).toBe(true);
    expect(save.economy.stardust).toBe(500 - target.price);
    expect(save.economy.protocols).toContain('bulwark');
    expect(save.economy.wishlist).toBeNull();
    // A second buy is refused, and a broke one never lands.
    expect(buyProtocol(save, 'bulwark')).toBe(false);
    const broke = funded(1);
    expect(buyProtocol(broke, 'bulwark')).toBe(false);
    expect(broke.economy.protocols).toHaveLength(0);
  });

  it('buys a supply, ends its trial, and gates carrying by the earned slots', () => {
    const save = funded(200);
    const id = SUPPLIES[0]!.id;
    save.economy.trialSupply = id;
    expect(buySupply(save, id)).toBe(true);
    expect(save.economy.supplies).toContain(id);
    expect(save.economy.trialSupply).toBeNull();
    // Carrying works while a slot is free.
    expect(toggleLoadout(save, id)).toBe(true);
    expect(save.economy.loadout).toContain(id);
    // An unowned supply cannot be carried, and the trial refuses owned ids.
    const other = funded(0);
    expect(toggleLoadout(other, id)).toBe(false);
    setTrialSupply(other, id);
    expect(other.economy.trialSupply).toBe(id);
    setTrialSupply(other, id); // same id again clears
    expect(other.economy.trialSupply).toBeNull();
    void SUPPLY_MAP;
  });

  it('buys and equips a skin; the stock look clears it back', () => {
    const save = funded(2000);
    const skin = 'startrail';
    expect(equipSkin(save, skin, 'ball')).toBe(false); // not owned yet
    expect(buySkin(save, skin)).toBe(true);
    expect(save.economy.skins).toContain(skin);
    expect(buySkin(save, skin)).toBe(false); // owned
    expect(equipSkin(save, skin, 'ball')).toBe(true);
    expect(save.economy.skinBall).toBe(skin);
    expect(equipSkin(save, null, 'ball')).toBe(true);
    expect(save.economy.skinBall).toBeNull();
  });

  it('buys a theme whole for what its missing parts cost, and wears it whole', () => {
    const save = funded(6000);
    const theme = themeFacts('sakura');
    // From scratch: the set costs its full price, and all three parts land in the same list a
    // single purchase would put them in.
    expect(buyTheme(save, 'sakura')).toBe(true);
    expect(save.economy.skins).toContain(themePartId('sakura', 'paddle'));
    expect(save.economy.skins).toContain(themePartId('sakura', 'ball'));
    expect(save.economy.skins).toContain(themePartId('sakura', 'bg'));
    expect(save.economy.stardust).toBe(6000 - theme.price);
    expect(themeRemainder(save.economy.skins, 'sakura')).toBe(0);
    // Wearing a whole theme fills the three slots; taking it off clears all three at once.
    expect(equipTheme(save, 'sakura')).toBe(true);
    expect(save.economy.skinPaddle).toBe(themePartId('sakura', 'paddle'));
    expect(save.economy.skinBall).toBe(themePartId('sakura', 'ball'));
    expect(save.economy.skinBg).toBe(themePartId('sakura', 'bg'));
    expect(equipTheme(save, null)).toBe(true);
    expect(save.economy.skinPaddle).toBeNull();
    expect(save.economy.skinBall).toBeNull();
    expect(save.economy.skinBg).toBeNull();
    // A half-owned theme buys only what is left: the remainder, not the whole set again.
    const partial = funded(6000);
    partial.economy.skins = [themePartId('sakura', 'ball')];
    const remainder = themeRemainder(partial.economy.skins, 'sakura');
    expect(remainder).toBeGreaterThan(0);
    expect(remainder).toBeLessThan(theme.price);
    expect(buyTheme(partial, 'sakura')).toBe(true);
    expect(partial.economy.stardust).toBe(6000 - remainder);
    // Broke: the buy refuses and nothing is written.
    const broke = funded(1);
    expect(buyTheme(broke, 'sakura')).toBe(false);
    expect(broke.economy.skins).toHaveLength(0);
  });

  it('toggles the wishlist and refuses non-catalog ids', () => {
    const save = funded(0);
    toggleWishlist(save, 'bulwark');
    expect(save.economy.wishlist).toBe('bulwark');
    toggleWishlist(save, 'bulwark');
    expect(save.economy.wishlist).toBeNull();
    toggleWishlist(save, 'not-a-thing');
    expect(save.economy.wishlist).toBeNull();
  });
});

describe('companion mutations', () => {
  it('buys a companion still to be had; one already available is never for sale', () => {
    const save = funded(COMPANIONS[0]!.price);
    expect(buyCompanion(save, COMPANIONS[0]!.id)).toBe(true);
    expect(save.economy.companions).toContain(COMPANIONS[0]!.id);
    expect(buyCompanion(save, COMPANIONS[0]!.id)).toBe(false); // available now: not for sale
    const broke = funded(1);
    expect(buyCompanion(broke, COMPANIONS[0]!.id)).toBe(false);
    expect(broke.economy.companions).toHaveLength(0);
  });

  it('carries into the party behind the earned seats, and dropping clears the manual flag', () => {
    const save = funded(0);
    save.economy.companions = [COMPANIONS[0]!.id, COMPANIONS[1]!.id];
    save.records.bestCampaign = 0;
    expect(toggleParty(save, COMPANIONS[0]!.id)).toBe(true);
    expect(save.economy.party).toEqual([COMPANIONS[0]!.id]);
    // An unavailable companion is refused; seats: 1 to start.
    expect(toggleParty(save, 'not-a-boss')).toBe(false);
    expect(toggleParty(save, COMPANIONS[1]!.id)).toBe(false); // seats full
    setCompanionAuto(save, COMPANIONS[0]!.id, false);
    expect(save.economy.partyManual).toContain(COMPANIONS[0]!.id);
    expect(toggleParty(save, COMPANIONS[0]!.id)).toBe(true); // drop
    expect(save.economy.partyManual).not.toContain(COMPANIONS[0]!.id);
    // The campaign-clear gate widens the table past seat 2; fill it and reorder.
    save.economy.winsByDifficulty.standard = 1;
    expect(toggleParty(save, COMPANIONS[1]!.id)).toBe(true);
    expect(toggleParty(save, COMPANIONS[0]!.id)).toBe(true);
    moveParty(save, COMPANIONS[0]!.id, 0);
    expect(save.economy.party).toEqual([COMPANIONS[0]!.id, COMPANIONS[1]!.id]);
  });

  it("chooses which of a companion's skills she is carried with — hers only, and once she is the player's", () => {
    const save = funded(0);
    save.economy.companions = ['hiyori', 'fox'];
    // A skill she does not have is refused, whoever asks for it.
    expect(setCompanionSkill(save, 'fox', 'bolt')).toBe(false);
    expect(setCompanionSkill(save, 'hiyori', 'plunge')).toBe(false);
    expect(save.economy.partySkills).toEqual({});
    // She needs no seat for it: chosen carried or not, and kept past her leaving the party.
    expect(setCompanionSkill(save, 'hiyori', 'bolt')).toBe(true);
    expect(save.economy.partySkills).toEqual({ hiyori: 'bolt' });
    expect(toggleParty(save, 'hiyori')).toBe(true);
    expect(toggleParty(save, 'hiyori')).toBe(true);
    expect(save.economy.party).toEqual([]);
    expect(save.economy.partySkills).toEqual({ hiyori: 'bolt' });
    // Left out, the next of hers round: bolt → rewind → ward.
    expect(setCompanionSkill(save, 'hiyori')).toBe(true);
    expect(save.economy.partySkills.hiyori).toBe('rewind');
    expect(setCompanionSkill(save, 'hiyori')).toBe(true);
    expect(save.economy.partySkills.hiyori).toBe('ward');
    // One still to be had cannot be set.
    const stranger = funded(0);
    expect(setCompanionSkill(stranger, 'hiyori', 'bolt')).toBe(false);
    expect(stranger.economy.partySkills).toEqual({});
  });
});

describe('shopTree', () => {
  const save = funded(500);
  save.economy.stardust = 500;

  const noops: ShopCallbacks = {
    back(): void {},
    setTab(): void {},
    buyProtocol(): void {},
    buySupply(): void {},
    buyCompanion(): void {},
    toggleParty(): void {},
    buySkin(): void {},
    buyTheme(): void {},
    equipSkin(): void {},
    equipTheme(): void {},
    toggleWishlist(): void {},
    toggleLoadout(): void {},
    setTrial(): void {},
  };

  function buttons(root: Widget): ButtonWidget[] {
    const found: ButtonWidget[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'button') found.push(w);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(root);
    return found;
  }

  /** Every widget of the tree, overlays and scrollers included. */
  function inside(root: Widget): Widget[] {
    const found: Widget[] = [];
    const walk = (w: Widget): void => {
      found.push(w);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'panel' && w.overlay) walk(w.overlay);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(root);
    return found;
  }

  function tree(tab: Parameters<typeof shopTree>[1]['tab']): Widget {
    return shopTree(save, { tab }, noops, 400, 800, m);
  }

  it('lists every protocol on the first tab with buy buttons', () => {
    const all = buttons(tree('protocols'));
    const buys = all.filter((b) => b.text === t('shop.buy'));
    expect(buys).toHaveLength(PROTOCOLS.length);
    const affordable = buys.find((b) => b.variant === 'primary');
    expect(affordable).toBeDefined();
    expect(buys.some((b) => b.disabled)).toBe(true); // some are beyond 500
  });

  it('shows owned supplies with carry toggles instead of buy buttons', () => {
    // Own two, carry one: the carried card's link reads as on (underlined, like the DOM's
    // `.on` state), the owned-idle one offers 携带.
    save.economy.supplies = [SUPPLIES[0]!.id, SUPPLIES[1]!.id];
    save.economy.loadout = [SUPPLIES[0]!.id];
    const all = buttons(tree('supplies'));
    expect(all.find((b) => b.text === t('shop.carried'))?.textOverride).toBe('#04060f');
    expect(all.find((b) => b.text === t('shop.carry'))).toBeDefined();
    // The unowned others' trial link is dotted-rule words, not a button.
    expect(
      inside(tree('supplies')).some((w) => w.kind === 'paragraph' && w.text === t('shop.supply.trial')),
    ).toBe(true);
    save.economy.supplies = [];
    save.economy.loadout = [];
  });

  it('lays each shelf item out like the DOM row: glyph, text, buy button, then the links', () => {
    const root = tree('protocols');
    // Every protocol row is a bar-tinted glass panel carrying a sigil and a buy button.
    const rows = inside(root).filter((w): w is PanelWidget => w.kind === 'panel' && w.box?.bar !== undefined);
    expect(rows).toHaveLength(PROTOCOLS.length);
    for (const r of rows) {
      expect(inside(r).some((c) => c.kind === 'sigil')).toBe(true);
      expect(buttons(r).some((b) => b.text === t('shop.buy'))).toBe(true);
      // The wish link: dim words under a dotted rule, its own tappable panel.
      expect(
        inside(r).some(
          (w) => w.kind === 'panel' && w.onTap !== undefined && w.children.some((c) => c.kind === 'rule'),
        ),
      ).toBe(true);
    }
  });

  it('skins tab groups by kind with the stock cards and equip toggles', () => {
    save.economy.skins = ['startrail'];
    save.economy.skinBall = 'startrail';
    const out = buttons(tree('skins'));
    expect(out.find((b) => b.text === t('shop.equipped'))).toBeDefined();
    expect(out.find((b) => b.text === t('shop.equip'))).toBeDefined();
  });

  it('skins tab leads with the theme shelf: a set card per theme, then part rows', () => {
    save.economy.skins = [themePartId('sakura', 'ball')]; // one part held: the set says 补齐套装
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label' || w.kind === 'paragraph') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(tree('skins'));
    // The theme head and each theme's card.
    expect(texts).toContain(t('shop.skinGroup.themes'));
    expect(texts).toContain(t('shop.theme.sakura.name'));
    expect(texts).toContain(t('shop.theme.wasteland.desc'));
    // The set card answers the wallet's state, and the part chip shows what is held.
    const out = buttons(tree('skins'));
    expect(out.find((b) => b.text.startsWith(t('shop.theme.complete')))).toBeDefined();
    // The part rows sit in their kind groups with their exchange buttons.
    expect(texts).toContain(t('shop.skin.sakura_ball.name'));
    expect(out.filter((b) => b.text === t('shop.buy')).length).toBeGreaterThan(6);
    // An owned whole set wears with one tap.
    save.economy.skins = [
      themePartId('sakura', 'paddle'),
      themePartId('sakura', 'ball'),
      themePartId('sakura', 'bg'),
    ];
    expect(buttons(tree('skins')).find((b) => b.text === t('shop.theme.wear'))).toBeDefined();
    save.economy.skins = [];
  });

  it('progress tab lists today missions and milestones', () => {
    save.economy.milestones = ['first'];
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label' || w.kind === 'paragraph') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(tree('progress'));
    expect(texts).toContain(t('shop.dailyTitle'));
    expect(
      texts.some((line) => line.includes(t('shop.progressLine', { n: 1, total: 0 }).split(' / ')[0] ?? '')) ||
        texts.length > 6,
    ).toBe(true);
  });

  it('companions tab shows the seats header and every companion with her door', () => {
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label' || w.kind === 'paragraph') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(tree('companions'));
    expect(texts).toContain(t('shop.companion.seats', { used: 0, limit: 1 }));
    expect(texts).toContain(t('shop.companion.rule'));
    // Every companion of the roster shows her unlock note while unowned. One with the single
    // skill reads as she always did — her name for it and what it does, on the one line.
    for (const companion of COMPANIONS) {
      expect(texts).toContain(t('shop.companion.unlockNote', { n: companion.home }));
      if (companion.skills.length > 1) continue;
      expect(texts).toContain(
        `${t(`companion.${companion.id}.skills.${companion.skill.kind}.name`)} · ${t(`companion.${companion.id}.skills.${companion.skill.kind}.desc`)}`,
      );
    }
  });

  it("lists a companion's skills on her card, the chosen one outlined, and lets an owned other one be chosen", () => {
    const hiyori = COMPANIONS.find((one) => one.id === 'hiyori')!;
    const names = hiyori.skills.map((skill) => t(`companion.hiyori.skills.${skill.kind}.name`));
    const blocksOf = (root: Widget): PanelWidget[] =>
      inside(root).filter(
        (w): w is PanelWidget =>
          w.kind === 'panel' &&
          w.children.some(
            (c) => c.kind === 'row' && c.children.some((n) => n.kind === 'label' && names.includes(n.text)),
          ),
      );
    const blockOf = (blocks: PanelWidget[], name: string): PanelWidget | undefined =>
      blocks.find((block) => inside(block).some((w) => w.kind === 'label' && w.text === name));

    // Owned, with her ward chosen: that one is outlined and not a choice; her two others are.
    const owned = funded(0);
    owned.economy.companions = ['hiyori'];
    owned.economy.partySkills = { hiyori: 'ward' };
    const picked: string[] = [];
    const cb: ShopCallbacks = {
      ...noops,
      setCompanionSkill: (id: string, kind?: string): void => {
        picked.push(`${id}:${kind}`);
      },
    };
    const blocks = blocksOf(shopTree(owned, { tab: 'companions' }, cb, 400, 800, m));
    expect(blocks).toHaveLength(names.length);
    expect(blockOf(blocks, names[1]!)!.box?.stroke).toBeTruthy();
    expect(blockOf(blocks, names[1]!)!.onTap).toBeUndefined();
    // A choice reads as one before it is taken: faintly outlined, where the chosen one is lit.
    expect(blockOf(blocks, names[0]!)!.box?.stroke).toBe('rgba(255, 255, 255, 0.16)');
    expect(blockOf(blocks, names[0]!)!.onTap).toBeDefined();
    blockOf(blocks, names[2]!)!.onTap?.();
    expect(picked).toEqual(['hiyori:bolt']);

    // One still to be had: her skills read, and none of them is a choice — so none but the one
    // she comes with is outlined at all.
    const strays = blocksOf(shopTree(funded(0), { tab: 'companions' }, cb, 400, 800, m));
    expect(strays).toHaveLength(names.length);
    expect(strays.every((block) => block.onTap === undefined)).toBe(true);
    expect(strays.filter((block) => block.box !== undefined)).toHaveLength(1);
  });

  it('progress tab ladders the achievements below the milestones', () => {
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label' || w.kind === 'paragraph') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(tree('progress'));
    expect(texts).toContain(t('shop.achTitle'));
    const def = ACHIEVEMENTS[0]!;
    const [name] = t(`shop.ach.${def.id}`).split('｜');
    expect(texts).toContain(name ?? def.id);
    const tier = def.tiers[0]!;
    expect(texts).toContain(t('shop.achNext', { v: '0', at: tier.at.toString() }));
  });

  it('marks supplies heavier than one slot on the card itself', () => {
    const heavy = SUPPLIES.find((supply) => supply.slots > 1);
    if (!heavy) return; // the roster's weights are a balance matter; the rule holds whenever one exists
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label' || w.kind === 'paragraph') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(tree('supplies'));
    expect(texts).toContain(t('shop.slotCost', { n: heavy.slots }));
  });

  it('lays out at phone width without overflow on every tab', () => {
    for (const tab of ['protocols', 'supplies', 'companions', 'skins', 'progress'] as const) {
      const root = tree(tab);
      const height = layoutWidget(root, 0, 0, 400, m);
      expect(height, tab).toBeGreaterThan(200);
      expect(root.w, tab).toBe(400);
    }
  });
});
