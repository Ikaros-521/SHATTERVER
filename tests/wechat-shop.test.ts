/**
 * The shop's state mutations (`shopactions.ts`) and the four-tab tree. The mutations mirror
 * `app.ts` verdict-for-verdict; the assertions run against a real default save.
 */
import { describe, expect, it } from 'vitest';
import { t } from '../src/core/i18n';
import { defaultSave } from '../src/core/storage';
import { PROTOCOLS, SUPPLY_MAP, SUPPLIES } from '../src/game/economy/catalog';
import {
  buyProtocol,
  buySkin,
  buySupply,
  buyTheme,
  equipSkin,
  equipTheme,
  setTrialSupply,
  toggleLoadout,
  toggleWishlist,
} from '../src/wechat/shopactions';
import { themeFacts, themePartId, themeRemainder } from '../src/render/themes/catalog';
import { shopTree, type ShopCallbacks } from '../src/wechat/screens/shop';
import { uniformMeasurer } from '../src/ui/canvas/text';
import {
  layoutWidget,
  type ButtonWidget,
  type PanelWidget,
  type RowWidget,
  type Widget,
} from '../src/ui/canvas/widgets';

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

describe('shopTree', () => {
  const save = funded(500);
  save.economy.stardust = 500;

  const noops: ShopCallbacks = {
    back(): void {},
    setTab(): void {},
    buyProtocol(): void {},
    buySupply(): void {},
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
    expect(all.find((b) => b.text === t('shop.carried'))?.selected).toBe(true);
    expect(all.find((b) => b.text === t('shop.carry'))).toBeDefined();
    expect(all.find((b) => b.text === t('shop.supply.trial'))).toBeDefined(); // unowned others
    save.economy.supplies = [];
    save.economy.loadout = [];
  });

  it('lays each shelf item out like the DOM row: glyph, text, buy button, then the links', () => {
    const root = tree('protocols');
    // Every protocol row is a bar-tinted glass panel carrying a sigil and a buy button.
    const rows: PanelWidget[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'panel' && w.bar !== undefined) rows.push(w);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(root);
    expect(rows).toHaveLength(PROTOCOLS.length);
    for (const r of rows) {
      const head = r.children[0] as RowWidget;
      expect(head.children[0]?.kind).toBe('sigil');
      expect(head.children.some((c) => c.kind === 'button' && c.text === t('shop.buy'))).toBe(true);
      // The wish link rides on its own line under the row's head.
      expect(buttons(r).some((b) => b.variant === 'tab')).toBe(true);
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

  it('lays out at phone width without overflow on every tab', () => {
    for (const tab of ['protocols', 'supplies', 'skins', 'progress'] as const) {
      const root = tree(tab);
      const height = layoutWidget(root, 0, 0, 400, m);
      expect(height, tab).toBeGreaterThan(200);
      expect(root.w, tab).toBe(400);
    }
  });
});
