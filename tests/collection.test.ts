import { describe, expect, it, vi } from 'vitest';
import indexHtml from '../index.html?raw';
import { dict } from '../src/core/i18n';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { zh } from '../src/i18n/zh';
import { bossCodexEntries } from '../src/game/bossCodex';
import { BOSS_LOOP, bossesDownedThrough } from '../src/game/characterBoss';
import { RELICS } from '../src/game/economy/relics';
import { catchupRevealItem } from '../src/ui/revealCatchup';
import { defaultSave, loadSave, storeSave } from '../src/core/storage';
import { Session } from '../src/game/session';
import { settleFinishedRun } from '../src/game/finish';

/**
 * The 典藏 screen: the boss card gallery, the relic fragments and the achievement ladders under
 * one roof. This file keeps it honest the way the boss codex test keeps the 图鉴 honest — the
 * markup exists, the card roster is the cast itself (no second table to drift), the copy is
 * complete and inside the platform's vocabulary in all four languages, and a card only lights
 * once the save's defeat record says so.
 */

// A real backing map: the round-trip tests go through storeSave's encoded blob.
const bucket = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => bucket.get(key) ?? null,
  setItem: (key: string, value: string) => void bucket.set(key, value),
  removeItem: (key: string) => void bucket.delete(key),
});

const BANNED =
  /死|杀|血|毒|疫|瘟|处决|邪魔|0MB|极致|最强|顶级|唯一|绝对|免安装|充值|付费|内购|购买|礼包|抽奖|开箱|转盘|钻石|赌博|色情|约炮/;
const BANNED_LATIN =
  /\b(KILLER|WEAPON|DEATH|BOMB|GAMBLE|GAMBLING|CASINO|PORN|LOOT|GACHA|REVIVE|LETHAL|PURCHASE|PAID)\b/i;

describe('the 典藏 screen exists', () => {
  it('has its menu entry, its screen and its three tabs in the markup', () => {
    expect(indexHtml).toContain('data-action="collection"');
    expect(indexHtml).toContain('id="screen-collection"');
    for (const tab of ['cards', 'relics', 'achievements']) {
      expect(indexHtml, `tab ${tab}`).toContain(`data-tab="${tab}"`);
    }
  });
});

describe('the card gallery walks with the cast', () => {
  it('is one card per character boss, derived from the roster itself', () => {
    const cards = bossCodexEntries().filter((entry) => entry.kind === 'character');
    expect(cards.map((entry) => entry.id)).toEqual(BOSS_LOOP.map((one) => one.def.id));
    expect(cards.length).toBe(10);
  });

  it('carries a skill name for every card, in every language', () => {
    const ids = BOSS_LOOP.map((one) => one.def.id);
    for (const table of [dict(), en, ja, ko]) {
      const skills = table.collection.cardSkill as Partial<Record<string, string>> | undefined;
      for (const id of ids) {
        expect(skills?.[id]?.trim().length, `${id} in ${table === dict() ? 'zh' : 'locale'}`).toBeGreaterThan(
          0,
        );
      }
      expect(table.collection.title.trim().length).toBeGreaterThan(0);
      expect(table.collection.tabCards.trim().length).toBeGreaterThan(0);
      expect(table.collection.tabAchievements.trim().length).toBeGreaterThan(0);
      expect(table.collection.cardLocked.trim().length).toBeGreaterThan(0);
      expect(table.collection.progressCards.trim().length).toBeGreaterThan(0);
    }
    expect(zh.menu.collection?.trim().length).toBeGreaterThan(0);
    expect(en.menu.collection?.trim().length).toBeGreaterThan(0);
    expect(ja.menu.collection?.trim().length).toBeGreaterThan(0);
    expect(ko.menu.collection?.trim().length).toBeGreaterThan(0);
  });

  it('stays inside the platform review vocabulary, all four locales', () => {
    const hits: string[] = [];
    const walk = (value: unknown, path: string): void => {
      if (typeof value === 'string') {
        if (BANNED.test(value) || BANNED_LATIN.test(value)) hits.push(`${path}: ${value}`);
      } else if (Array.isArray(value)) {
        value.forEach((entry, i) => walk(entry, `${path}[${i}]`));
      } else if (value && typeof value === 'object') {
        for (const [key, entry] of Object.entries(value)) walk(entry, `${path}.${key}`);
      }
    };
    walk(zh.collection, 'zh.collection');
    walk(en.collection, 'en.collection');
    walk(ja.collection, 'ja.collection');
    walk(ko.collection, 'ko.collection');
    expect(hits).toEqual([]);
  });

  it('the manuscript collection is one card per relic, and speaks both group headers in every language', () => {
    expect(RELICS.length).toBe(23);
    for (const table of [dict(), en, ja, ko]) {
      expect(table.collection.groupBoss?.trim().length).toBeGreaterThan(0);
      expect(table.collection.groupRelics?.trim().length).toBeGreaterThan(0);
      expect(table.collection.progressRelics?.trim().length).toBeGreaterThan(0);
      expect(table.collection.relicLocked?.trim().length).toBeGreaterThan(0);
    }
  });

  it('the acquisition ceremony speaks in every language: title, relic title, hint, badge', () => {
    for (const table of [dict(), en, ja, ko]) {
      const name = table === dict() ? 'zh' : 'locale';
      expect(table.collection.cardObtained.trim().length, `cardObtained ${name}`).toBeGreaterThan(0);
      expect(table.collection.relicObtained.trim().length, `relicObtained ${name}`).toBeGreaterThan(0);
      expect(table.collection.revealHint.trim().length, `revealHint ${name}`).toBeGreaterThan(0);
      expect(table.collection.badgeNew.trim().length, `badgeNew ${name}`).toBeGreaterThan(0);
    }
  });

  it('the catch-up pick hands a loyal save its newest owned card, stale ids skipped', () => {
    const save = defaultSave();
    save.records.bossDefeated = ['fox', 'vesper'];
    expect(catchupRevealItem(save)).toEqual({ kind: 'boss', id: 'vesper' });
    save.records.bossDefeated = ['vesper', 'retired-boss'];
    expect(catchupRevealItem(save)).toEqual({ kind: 'boss', id: 'vesper' });
    save.records.bossDefeated = ['retired-boss'];
    save.economy.relics = ['sh1', 'kp-fox'];
    expect(catchupRevealItem(save)).toEqual({ kind: 'relic', id: 'kp-fox' });
    save.economy.relics = ['retired-relic'];
    expect(catchupRevealItem(save)).toBeNull();
  });

  it('a save that predates the ceremony marker loads as not-yet-introduced', () => {
    const save = defaultSave();
    delete (save.records as Partial<typeof save.records>).revealIntroduced;
    storeSave(save);
    expect(loadSave()?.records.revealIntroduced).toBe(false);
    expect(defaultSave().records.revealIntroduced).toBe(false);
  });
});

describe('the defeat record lights the cards', () => {
  it('backfills from the campaign reach: home level strictly below it', () => {
    expect(bossesDownedThrough(0)).toEqual([]);
    // Reached 11 means the fox at 10 fell on the way; a loss ON 10 would read 10.
    expect(bossesDownedThrough(11)).toEqual(['fox']);
    expect(bossesDownedThrough(25)).toEqual(['fox', 'vesper', 'hiyou']);

    expect(bossesDownedThrough(51)).toEqual([
      'fox',
      'vesper',
      'hiyou',
      'knight',
      'flore',
      'ikaros',
      'nymph',
      'astraea',
      'chaos',
    ]);
    expect(bossesDownedThrough(56)).toEqual(BOSS_LOOP.map((one) => one.def.id));
  });

  it('keeps the record through a save round-trip', () => {
    const save = defaultSave();
    save.records.bossDefeated = ['fox', 'nymph'];
    storeSave(save);
    expect(loadSave()?.records.bossDefeated).toEqual(['fox', 'nymph']);
  });

  it('a save predating the field earns its campaign backfill', () => {
    const save = defaultSave();
    save.records.bestCampaign = 31;
    delete (save.records as Partial<typeof save.records>).bossDefeated;
    storeSave(save);
    // 31 reach: every home level strictly below it fell on the way — up to flore's 30; a loss ON
    // 31 leaves 31's own boss standing.
    expect(loadSave()?.records.bossDefeated).toEqual(['fox', 'vesper', 'hiyou', 'knight', 'flore']);
  });

  it('a scoring run folds the bosses it put down; a training run folds nothing', () => {
    // A real session at the fox's own level, stopped after a moment: the fold path reads the
    // world's tally, and the tally here is set by hand so the test stays about the fold.
    const session = new Session('campaign', 10, {
      starter: { id: 't', name: '', en: '', desc: '', color: 0, grants: {}, crystals: 0 },
      level: 10,
    });
    session.start();
    session.world.bossesDowned.push('fox');

    const save = defaultSave();
    settleFinishedRun(save, session, false, true, 't');
    expect(save.records.bossDefeated).toContain('fox');

    const trainingSave = defaultSave();
    settleFinishedRun(trainingSave, session, false, false, 't');
    expect(trainingSave.records.bossDefeated).toEqual([]);
  });
});
