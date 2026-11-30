import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import { dict } from '../src/core/i18n';
import { bossCodexCode, bossCodexDesc, bossCodexEntries, bossCodexName } from '../src/game/bossCodex';
import { characterFor } from '../src/game/characterBoss';
import { FLORE } from '../src/game/flore';
import { FOX } from '../src/game/fox';
import { HIYOU } from '../src/game/hiyou';
import { KNIGHT } from '../src/game/knight';
import { BOSSES } from '../src/game/levels/definitions';
import { BOSS_EVERY, CAMPAIGN_LENGTH } from '../src/game/levels/generator';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { TABS } from '../src/wechat/screens/codex';
import { VESPER } from '../src/game/vesper';

/**
 * The Boss 图鉴 walks in step with the bosses themselves. A boss is added to the game and this
 * file is what keeps the 图鉴 honest: the roster must name everyone the registries know, every
 * roster entry must have its copy in every language, and both codex screens (the DOM tabs and
 * the WeChat tree) must carry the tab. Add a boss, run the suite, and the missing 图鉴 pieces
 * are exactly what fails.
 */

describe('the boss codex walks with the bosses', () => {
  it('names everyone the registries know, once each', () => {
    const entries = bossCodexEntries();
    const cast = [FOX, VESPER, HIYOU, KNIGHT, FLORE].map((def) => def.id);
    const rosters = [...cast, ...BOSSES.map((boss) => boss.id)];
    expect(entries.map((entry) => entry.id).sort(), 'every boss, and only bosses').toEqual(
      [...new Set(rosters)].sort(),
    );
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
  });

  it('stands them where the game stands them: the cast by sector, the lattice by its endless lap', () => {
    for (const entry of bossCodexEntries()) {
      if (entry.kind !== 'character') continue;
      // A character boss's level is the sector the cast puts her on, and she answers to it.
      const def = characterFor(entry.level!);
      expect(def?.id, `${entry.id} stands on level ${entry.level}`).toBe(entry.id);
    }
    // The character slots' colours are the fights' own, not hand-picked duplicates.
    const colours = new Map(
      bossCodexEntries()
        .filter((e) => e.kind === 'character')
        .map((e) => [e.id, e.color]),
    );
    expect(colours.get('fox')).toBe(FOX.color);
    expect(colours.get('vesper')).toBe(VESPER.color);
    expect(colours.get('hiyou')).toBe(HIYOU.color);
    expect(colours.get('knight')).toBe(KNIGHT.color);
    expect(colours.get('flore')).toBe(FLORE.color);

    // Every lattice boss stands somewhere: its campaign slot, or the first endless boss level
    // whose slot cycles round to it.
    for (const boss of BOSSES) {
      const entry = bossCodexEntries().find((one) => one.id === boss.id);
      expect(entry, `${boss.id} is in the roster`).toBeTruthy();
      if (!entry) continue;
      if (entry.level !== null) {
        expect(entry.level % BOSS_EVERY).toBe(0);
        continue;
      }
      expect(entry.endlessFrom, `${boss.id} endless level`).toBeGreaterThan(CAMPAIGN_LENGTH);
      const index = BOSSES.findIndex((one) => one.id === boss.id);
      expect(Math.round(entry.endlessFrom! / BOSS_EVERY - 1) % BOSSES.length).toBe(index);
    }
  });

  it('has its copy in every language, for every boss, under codex.bossDesc', () => {
    const ids = bossCodexEntries().map((entry) => entry.id);
    expect(ids.length).toBeGreaterThanOrEqual(7);
    for (const table of [dict(), en, ja, ko]) {
      const descs = table.codex.bossDesc as Partial<Record<string, string>> | undefined;
      for (const id of ids) {
        expect(descs?.[id]?.trim().length, `${table === dict() ? 'zh' : 'unknown'}: ${id}`).toBeGreaterThan(
          0,
        );
      }
      expect(table.codex.tabBosses?.trim().length).toBeGreaterThan(0);
    }
    // The names resolve too: no roster id falls back to itself.
    for (const entry of bossCodexEntries()) {
      expect(bossCodexName(entry), `name of ${entry.id}`).not.toBe(entry.id);
      expect(bossCodexCode(entry).length, `code of ${entry.id}`).toBeGreaterThan(0);
      expect(bossCodexDesc(entry).length, `desc of ${entry.id}`).toBeGreaterThan(0);
    }
  });

  it('is on both codex screens: the DOM tab and the WeChat tab', () => {
    const html = indexHtml;
    expect(html).toContain('data-tab="bosses"');
    expect(
      TABS.some((tab) => tab.id === 'bosses'),
      'the WeChat codex has the bosses tab',
    ).toBe(true);
  });
});
