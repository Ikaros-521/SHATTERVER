import { describe, expect, it } from 'vitest';
import { PATTERNS } from '../src/game/bossShots';
import { BOSS_LOOP } from '../src/game/characterBoss';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { zh } from '../src/i18n/zh';

const isSome = <T>(value: T | undefined): value is T => value !== undefined;

/**
 * The hit log adds a lot of player-facing copy at once — source labels, move names, coping tips,
 * a colour legend, twelve defeat quotes — and every word of it rides the Toy bundle. This is the
 * economy-copy test's pattern over the new namespaces: the guard runs over the canonical Chinese,
 * every other locale's `log` namespace, and the `over` keys the cause block reads.
 */

const BANNED = /死|杀|血|毒|疫|瘟|处决|武器|弹药|军事|尸体|魔法|精灵|精霊|海神|神殿|封禁|封印|弹丸|标靶|追尾|追踪弹|回击弹|0MB|极致|最强|顶级|绝对|唯一|免安装|充值|付费|抽奖|抽卡|ガチャ|課金/;
const BANNED_LATIN = /\b(KILLER|WEAPON\w*|DEATH|BOMB|GAMBLE|GAMBLING|CASINO|GACHA|LOOT|LETHAL|CORPSE|BLOOD\w*)\b/i;

const hits: string[] = [];

function walk(value: unknown, path: string): void {
  if (typeof value === 'string') {
    if (BANNED.test(value)) hits.push(`${path}: ${value}`);
    else if (BANNED_LATIN.test(value)) hits.push(`${path}: ${value}`);
  } else if (Array.isArray(value)) {
    value.forEach((entry, i) => walk(entry, `${path}[${i}]`));
  } else if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) walk(entry, `${path}.${key}`);
  }
}

describe('the hit log copy stays inside the platform review vocabulary', () => {
  it('the canonical Chinese log namespace is clean', () => {
    walk(zh.log, 'zh.log');
    expect(hits).toEqual([]);
  });

  it('every other locale is clean too', () => {
    walk(en.log, 'en.log');
    walk(ja.log, 'ja.log');
    walk(ko.log, 'ko.log');
    expect(hits).toEqual([]);
  });

  it('the over keys the cause block reads are clean, in every locale', () => {
    for (const [name, dict] of [['zh', zh], ['en', en], ['ja', ja], ['ko', ko]] as const) {
      const over = dict.over as Record<string, unknown>;
      walk(
        {
          causeTitle: over.causeTitle,
          causeLast: over.causeLast,
          causeTimeline: over.causeTimeline,
          causeTaken: over.causeTaken,
          causeDealt: over.causeDealt,
          causeTip: over.causeTip,
          causeClean: over.causeClean,
          copyDiag: over.copyDiag,
          diagCopied: over.diagCopied,
          diagManual: over.diagManual,
          quotes: over.quotes,
        },
        `${name}.over`,
      );
      expect(hits).toEqual([]);
    }
  });

  it('every locale carries twelve defeat quotes, none empty, none repeated', () => {
    for (const dict of [zh, en, ja, ko]) {
      const quotes = dict.over.quotes;
      expect(quotes.length).toBe(12);
      for (const quote of quotes) expect(quote.trim()).not.toBe('');
      expect(new Set(quotes).size).toBe(12);
    }
  });

  it('names every move key the patterns throw, so a shot never reads as its raw key', () => {
    // The registry keys (`bossShots.ts` PATTERNS plus the world's two synthetic ones) must all
    // have wording in every locale — `t('log.moves.<key>')` falls back to the raw key only for
    // keys that have not been invented yet. Read off the registry, so a pattern yet to be
    // written cannot arrive without its name.
    const keys = [
      ...Object.keys(PATTERNS),
      'aimed',
      'jam',
      'steal',
    ];
    // And every skill the cast cries, read off the roster the same way: a cried attack shows its
    // name in the log, and a name missing from the table reads as its raw key.
    const skills = [
      ...new Set(BOSS_LOOP.flatMap((entry) => entry.def.attacks.map((attack) => attack.cry).filter(isSome))),
    ];
    expect(skills.length).toBeGreaterThanOrEqual(8);
    for (const dict of [zh, en, ja, ko]) {
      for (const key of keys) {
        const move = (dict.log.moves as Record<string, string>)[key];
        expect(move?.trim(), `${key}`).not.toBe('');
      }
      for (const skill of skills) {
        expect((dict.log.skills as Record<string, string>)[skill]?.trim(), `${skill}`).not.toBe('');
      }
    }
  });
});
