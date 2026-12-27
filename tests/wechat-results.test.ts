/**
 * The shared run settlement (`game/finish.ts`) and the results screen built from it.
 *
 * The settlement test drives a real `Session` object but fakes its aggregates by writing the
 * run's fields directly — the settlement reads the run, it does not simulate it.
 */
import { describe, expect, it } from 'vitest';
import { t } from '../src/core/i18n';
import { randomSeed } from '../src/core/rng';
import { defaultSave, runRank, type RunRecord } from '../src/core/storage';
import { Session } from '../src/game/session';
import { settleFinishedRun } from '../src/game/finish';
import { RELICS, relicTitle } from '../src/game/economy/relics';
import { resultsTree } from '../src/wechat/screens/results';
import { uniformMeasurer } from '../src/ui/canvas/text';
import {
  layoutWidget,
  type ButtonWidget,
  type LabelWidget,
  type PanelWidget,
  type RowWidget,
  type Widget,
} from '../src/ui/canvas/widgets';

const m = uniformMeasurer(0.5);

/** A session far enough into an endless run to have aggregates to settle. */
function session(): Session {
  const s = new Session('endless', randomSeed(), {});
  s.start();
  s.run.score = 1_254_530;
  s.run.levelsCleared = 9;
  s.run.level = 10;
  s.run.maxCombo = 64;
  s.run.totalDamage = 480_000;
  s.run.kills = 620;
  s.run.time = 540;
  s.run.perfects = 3;
  s.run.capsules = 5;
  s.run.overdrives = 2;
  s.run.reactionTriggers = 4;
  s.run.bosses = 1;
  return s;
}

describe('settleFinishedRun', () => {
  it('records the run, counts records fresh and stores the save', () => {
    const save = defaultSave();
    // The run counter moves at the start of a scoring run (the DOM App's startRun), not here.
    save.records.runs = 1;
    const s = session();
    const result = settleFinishedRun(save, s, false, true, 'blank');
    expect(result.record).not.toBeNull();
    expect(result.record?.level).toBe(10); // levelsCleared 9 + 1 on a loss
    expect(result.fresh).toContain('level');
    expect(result.fresh).toContain('score');
    expect(save.records.runs).toBe(1); // settlement does not double-count the started run
    expect(save.records.bestEndless).toBe(10);
    expect(save.records.bestScore).toBe(1_254_530);
    expect(save.records.history).toHaveLength(1);
    expect(result.rank).toEqual({ rank: 1, total: 1 });
    // A plain random run goes to the cloud boards.
    expect(result.cloudEligible).toBe(true);
    // 星尘: first-run gift pays on the first scored run.
    expect(result.payout?.gift).toBeGreaterThan(0);
    expect(save.economy.stardust).toBe(result.payout?.total ?? 0);
    expect(save.economy.firstGift).toBe(true);
  });

  it('pays nothing on an unscored run and records nothing', () => {
    const save = defaultSave();
    const s = session();
    const result = settleFinishedRun(save, s, false, false, null);
    expect(result.record).toBeNull();
    expect(result.cloudEligible).toBe(false);
    expect(result.payout).toBeNull();
    expect(save.records.runs).toBe(0);
    expect(save.records.history).toHaveLength(0);
    expect(save.economy.firstGift).toBe(false);
  });

  it('pays no 星尘 on a fixed-seed save while records still count, and exempts the cloud boards', () => {
    const save = defaultSave();
    save.settings.seed = '12345';
    const s = session();
    const result = settleFinishedRun(save, s, true, true, null);
    expect(result.payout).toBeNull();
    // The record stays local — a replayed seed must not crown the boards.
    expect(result.record).not.toBeNull();
    expect(result.cloudEligible).toBe(false);
    expect(save.records.wins).toBe(1);
    expect(result.record?.won).toBe(true);
    expect(result.record?.level).toBe(10); // a win at level 10 reaches 10
  });

  it('ranks against the same-mode history, competition style', () => {
    const save = defaultSave();
    const first = settleFinishedRun(save, session(), false, true, null);
    const second = settleFinishedRun(save, session(), false, true, null);
    expect(first.rank?.rank).toBe(1);
    expect(second.rank?.rank).toBe(1); // the newer run scored higher (fresh random run)
    expect(second.rank?.total).toBe(2);
    // And the rank helper agrees with the stored history.
    const history = save.records.history;
    expect(runRank(history, history[0]?.score ?? 0)).toBe(1);
  });
});

/** A minimal structured readout for the cause panel: one last hit, one timeline entry, both shares. */
function causeData() {
  return {
    last: { text: '焰狐·灼华 · 连发', color: 0xff3d5a, prev: 3, hp: 2 },
    timeline: [
      {
        when: '12.4s',
        label: '焰狐·灼华 · 连发',
        color: 0xff3d5a,
        amount: 1,
        prev: 3,
        hp: 2,
        text: '焰狐·灼华 · 连发  -1  3→2',
      },
    ],
    taken: [{ label: '弹幕', color: 0xff3d5a, amount: 5 }],
    dealt: [{ label: '砖块', color: 0x27e0ff, pct: 1 }],
    tip: null,
    quote: '试语录',
  };
}

describe('resultsTree', () => {
  const acts = {
    retry(): void {},
    menu(): void {},
    history(): void {},
    cloud(): void {},
  };

  /** One stored run, enough for the tree's headline, tiles and payout lines. */
  function recordOf(): RunRecord {
    return {
      mode: 'endless',
      difficulty: 'standard',
      score: 12_345,
      level: 7,
      code: '∞7',
      name: '落星之野',
      combo: 9,
      damage: 800,
      kills: 40,
      time: 100,
      won: false,
      date: 1,
      seed: 1,
      build: {},
    };
  }

  function tree(model: Parameters<typeof resultsTree>[0]): Widget {
    return resultsTree(model, acts, 400, 800, m);
  }

  it('shows outcome, score, tiles and every button on a scored run', () => {
    const save = defaultSave();
    const s = session();
    const result = settleFinishedRun(save, s, false, true, 'blank');
    const texts: string[] = [];
    const btns: ButtonWidget[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label' || w.kind === 'paragraph') texts.push(w.text);
      if (w.kind === 'button') btns.push(w);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(tree({ won: false, ...result, uploadLine: t('net.uploaded'), uploadOk: true, build: [] }));
    expect(texts).toContain(t('over.titleLost'));
    expect(texts).toContain(t('over.newRecord'));
    expect(texts).toContain(t('over.tileScore'));
    expect(texts).toContain(t('over.tileTime'));
    expect(texts).toContain(t('net.uploaded'));
    // The DOM footer's four entries: retry, then the boards, then back to the menu.
    expect(btns.map((b) => b.text)).toEqual([
      t('over.retry'),
      t('over.viewHistory'),
      t('over.cloudBoard'),
      t('over.backToMenu'),
    ]);
  });

  it('lays the stat tiles two to a row, the score tile lit in the accent', () => {
    const save = defaultSave();
    const result = settleFinishedRun(save, session(), false, true, 'blank');
    const root = tree({ won: false, ...result, uploadLine: null, uploadOk: false, build: [] });
    layoutWidget(root, 0, 0, 400, m);
    // Find the tile rows: each holds two stretch panels with a tracked caption.
    const rows: RowWidget[] = [];
    const walk = (w: Widget): void => {
      if (
        w.kind === 'row' &&
        w.children.length === 2 &&
        w.children.every((c) => c.kind === 'panel' && c.bg)
      ) {
        rows.push(w);
      }
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(root);
    expect(rows).toHaveLength(3); // six tiles, two to a line
    for (const line of rows) {
      const xs = line.children.map((c) => c.x);
      expect(new Set(xs).size).toBe(2); // side by side, not stacked
      const last = line.children[1]!;
      expect(last.x + last.w).toBeLessThanOrEqual(400.5);
    }
    // The first tile is the score, drawn in the accent with its glow.
    const score = (rows[0]!.children[0] as PanelWidget).children[2] as LabelWidget;
    expect(score.colorOverride).toBe('rgba(39, 224, 255, 1)');
  });

  it('shows the final build as a sigil grid, and nothing when the run had no upgrades', () => {
    const save = defaultSave();
    const result = settleFinishedRun(save, session(), false, true, 'blank');
    const collect = (build: { id: string; level: number }[]): { marks: number; texts: string[] } => {
      let marks = 0;
      const texts: string[] = [];
      const walk = (w: Widget): void => {
        if (w.kind === 'sigil') marks++;
        if (w.kind === 'label') texts.push(w.text);
        if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
        if (w.kind === 'scroll') walk(w.child);
      };
      walk(tree({ won: false, ...result, uploadLine: null, uploadOk: false, build }));
      return { marks, texts };
    };
    const withBuild = collect([
      { id: 'laser', level: 2 },
      { id: 'multiball', level: 1 },
    ]);
    expect(withBuild.marks).toBe(2);
    expect(withBuild.texts).toContain('FINAL BUILD');
    expect(withBuild.texts).toContain('2'); // the level sits at the tile's corner
    expect(withBuild.texts).toContain('1');
    const bare = collect([]);
    expect(bare.marks).toBe(0);
    expect(bare.texts).not.toContain('FINAL BUILD');
  });

  it('names the achievement and the relic in the payout parts when one landed', () => {
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label' || w.kind === 'paragraph') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    const record = recordOf();
    walk(
      tree({
        won: false,
        record,
        fresh: [],
        rank: null,
        payout: {
          earned: 10,
          runPaid: 10,
          halved: false,
          gift: 0,
          firstUse: 0,
          milestones: 0,
          milestoneCount: 0,
          missions: 0,
          achievements: 120,
          relic: RELICS[0]!.id,
          total: 130,
        },
        uploadLine: null,
        uploadOk: false,
        build: [],
      }),
    );
    expect(texts).toContain(t('shop.earnedLine', { n: 130 }));
    // The parts ride one paragraph that wraps at layout, so each part is matched per line.
    expect(texts.some((line) => line.includes(t('shop.earnedAchievements', { n: 120 })))).toBe(true);
    expect(
      texts.some((line) => line.includes(t('shop.relicFound', { name: relicTitle(RELICS[0]!.id) }))),
    ).toBe(true);
  });

  it('reduces to the outcome headline on an unscored run', () => {
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(
      tree({
        won: false,
        record: null,
        fresh: [],
        rank: null,
        payout: null,
        uploadLine: null,
        uploadOk: false,
        build: [],
      }),
    );
    expect(texts).toContain(t('over.titleLost'));
    expect(texts.some((line) => line.includes(t('over.tileScore')))).toBe(false);
  });

  it('shows the cause lines, the quote and the copy button when the shell carries a cause', () => {
    const texts: string[] = [];
    const btns: ButtonWidget[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label' || w.kind === 'paragraph') texts.push(w.text);
      if (w.kind === 'button') btns.push(w);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(
      resultsTree(
        {
          won: false,
          record: recordOf(),
          fresh: [],
          rank: null,
          payout: null,
          uploadLine: null,
          uploadOk: false,
          build: [],
          cause: {
            heading: t('over.causeTitle'),
            lines: [`${t('over.causeLast')}  焰狐·灼华 · 连发  3→2`, `${t('over.causeTaken')}  弹幕 5`],
            quote: '试语录',
            diag: 'SHATTERVERSE diag',
            data: causeData(),
          },
        },
        { ...acts, copyDiag(): void {} },
        400,
        800,
        m,
      ),
    );
    expect(texts).toContain(t('over.causeLast'));
    expect(texts.some((line) => line.includes('焰狐·灼华 · 连发'))).toBe(true);
    expect(texts).toContain('「试语录」');
    // The copy button joins the scroll body; the pinned footer keeps its own three.
    expect(btns.map((b) => b.text)).toContain(t('over.copyDiag'));
    expect(btns.filter((b) => b.text === t('over.backToMenu'))).toHaveLength(1);
  });

  it('renders no cause block when the shell carries none', () => {
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(
      tree({
        won: false,
        record: recordOf(),
        fresh: [],
        rank: null,
        payout: null,
        uploadLine: null,
        uploadOk: false,
        build: [],
        cause: null,
      }),
    );
    expect(texts).not.toContain(t('over.causeTitle'));
  });

  it('offers the lab’s route under the tiles when the settled build points at one, and only then', () => {
    const fired: string[] = [];
    const save = defaultSave();
    const result = settleFinishedRun(save, session(), false, true, 'blank');
    const base = {
      won: false,
      ...result,
      uploadLine: null,
      uploadOk: false,
      build: [],
      cause: null,
    };
    const route = {
      title: '流派研究 · 无限分裂',
      line: '下一步 · 分裂协议 Lv2 · 1/3',
      sigil: 'recursion',
      color: 0x58edff,
      mark: '▷',
      ring: false,
    };
    const find = (root: Widget, pred: (w: Widget) => boolean): Widget | null => {
      let hit: Widget | null = null;
      const step = (w: Widget): void => {
        if (hit) return;
        if (pred(w)) hit = w;
        if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(step);
        if (w.kind === 'scroll') step(w.child);
      };
      step(root);
      return hit;
    };
    const textsOf = (w: Widget): string[] => {
      const out: string[] = [];
      const step = (x: Widget): void => {
        if (x.kind === 'label' || x.kind === 'paragraph') out.push(x.text);
        if (x.kind === 'panel' || x.kind === 'row') x.children.forEach(step);
      };
      step(w);
      return out;
    };
    // No route: the debrief carries no link at all.
    const plain = resultsTree({ ...base, research: null }, { ...acts, research: () => fired.push('lab') }, 400, 800, m);
    expect(find(plain, (w) => textsOf(w).includes(route.title))).toBeNull();

    const linked = resultsTree(
      { ...base, research: route },
      { ...acts, research: () => fired.push('lab') },
      400,
      800,
      m,
    );
    layoutWidget(linked, 0, 0, 400, m);
    const link = find(linked, (w) => w.kind === 'panel' && !!w.onTap && textsOf(w)[0] === route.title);
    expect(link).not.toBeNull();
    // The link carries the route's title and line, beside its mark and chevron.
    expect(textsOf(link!)).toEqual(expect.arrayContaining([route.title, route.line]));
    // Under the tiles and above the payout: the link stands in the body's lower half.
    expect(link!.y).toBeGreaterThan(400);
    (link as PanelWidget & { onTap: () => void }).onTap();
    expect(fired).toEqual(['lab']);
  });
});
