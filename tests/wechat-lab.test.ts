/**
 * The build lab on the WeChat shell: the 流派研究 and 融合场 screens must fit a phone at every
 * state a save can be in (locked paths, starred ones, a result just in, both tabs), every tile
 * must answer a tap, the shared preview must read the DOM's rules off the save, and the shell's
 * two writes into the lab's state must be the DOM panels' own.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { setLang, t } from '../src/core/i18n';
import { defaultSave, type SaveData } from '../src/core/storage';
import { arcadeConfig, arcadeOpen, type ArcadeId } from '../src/game/arcade';
import { DRIVES, driveById } from '../src/game/drives';
import { PATHS, freshResearch, pathById, pathProgress, rotationAt, type PathId } from '../src/game/research';
import { FUSIONS } from '../src/game/fusion';
import { TRIALS, trialConfig } from '../src/game/trials';
import { starterDesc, starterName, upgradeNameById } from '../src/i18n/content';
import { labLink } from '../src/ui/canvas/lablink';
import { uniformMeasurer } from '../src/ui/canvas/text';
import { forEachWidget, hitTest, layoutWidget, type Widget } from '../src/ui/canvas/widgets';
import { arcadeTree, type ArcadeActions } from '../src/wechat/screens/arcade';
import { researchTree, type ResearchActions } from '../src/wechat/screens/research';
import { equipSkill, toggleTrack } from '../src/wechat/labactions';
import {
  ARCADE_COMBOS,
  arcadeCount,
  arcadeLabel,
  arcadeName,
  driveGuideLines,
  missionsLine,
  researchPreview,
  trialLabel,
} from '../src/wechat/researchmodel';

const m = uniformMeasurer(0.5);
const SIZES: [string, number, number][] = [
  ['phone', 420, 760],
  ['small', 360, 640],
];
const PRIMARIES = DRIVES.map((d) => d.id);

const noop = (): void => {};
const researchActions: ResearchActions = {
  back: noop,
  select: noop,
  toggleTrack: noop,
  start: noop,
  choose: noop,
  visitArcade: noop,
};
const arcadeActions: ArcadeActions = {
  back: noop,
  select: noop,
  setGroup: noop,
  study: noop,
  equip: noop,
  start: noop,
};

/** A save that has played the lab a while: two stars, one worn, a few peaks, clear times. */
function labSave(): SaveData {
  const save = defaultSave();
  const state = save.records.research;
  state.stars = ['recursion', 'supernova'];
  state.equipped = ['supernova'];
  state.bestMs = { recursion: 18400 };
  state.tracked = 'rebound';
  state.peaks = { split: 1, explosive: 1, blastcore: 2 };
  state.fusionBest = { network: 40200 };
  return save;
}

/** A path the fixture has not opened, and that today's rotation is not featuring. */
function lockedPath(): PathId {
  const shut = (['rebound', 'eventhorizon', 'perpetuum', 'pinpoint'] as PathId[]).filter(
    (id) => id !== rotationAt().today.id,
  );
  return shut[0]!;
}

/** Fires a widget's tap, or fails the test saying what was under the point instead. */
function fire(w: Widget | null | undefined): void {
  if (!w) throw new Error('nothing there to tap');
  if ((w.kind === 'panel' || w.kind === 'button' || w.kind === 'tile') && w.onTap) w.onTap();
  else throw new Error(`not a tap target: ${w.kind}`);
}

/** The buttons under the tree, disabled ones included, by their text. */
function buttons(root: Widget): string[] {
  const out: string[] = [];
  forEachWidget(root, (w) => {
    if (w.kind === 'button') out.push(w.text + (w.disabled ? '(disabled)' : ''));
  });
  return out;
}

/** Fires the one button under the tree whose text is exactly this. */
function press(root: Widget, text: string): void {
  const hits: Widget[] = [];
  forEachWidget(root, (w) => {
    if (w.kind === 'button' && w.text === text) hits.push(w);
  });
  expect(hits, `button "${text}"`).toHaveLength(1);
  fire(hits[0]);
}

/** Every label text under the tree. */
function labels(root: Widget): string[] {
  const out: string[] = [];
  forEachWidget(root, (w) => {
    if (w.kind === 'label') out.push(w.text);
  });
  return out;
}

/** The tappable panels with a label under them starting with the prefix. */
function tapPanels(root: Widget, prefix: string): Widget[] {
  const out: Widget[] = [];
  forEachWidget(root, (w) => {
    if (w.kind !== 'panel' || !w.onTap) return;
    if (labels(w).some((text) => text.startsWith(prefix))) out.push(w);
  });
  return out;
}

/**
 * A dialog tree's fit: nothing past either edge, the dialog box inside the 92% cap, and every
 * inner scroller no taller than its own viewport (its content may run on inside it).
 */
function misfits(root: Widget, width: number, height: number): string[] {
  const bad: string[] = [];
  if (root.w !== width || root.h !== height) bad.push(`root ${root.w}x${root.h} != ${width}x${height}`);
  const walk = (w: Widget, path: string): void => {
    if (w.x < -0.5 || w.x + w.w > width + 0.5) bad.push(`${path}:${w.kind} [${Math.round(w.x)}, ${Math.round(w.x + w.w)}]`);
    if (w.kind === 'scroll') {
      if (w.h > w.viewportH + 0.5) bad.push(`${path}:scroll h=${Math.round(w.h)} > viewport ${w.viewportH}`);
      walk(w.child, `${path}/s`);
      return;
    }
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach((c, i) => walk(c, `${path}/${i}`));
  };
  walk(root, 'root');
  // The page scroller's one child is the dialog box: `.dialog-tall`'s `max-height: 92vh`.
  if (root.kind === 'scroll' && root.child.h > Math.round(height * 0.92) + 0.5) {
    bad.push(`dialog box ${Math.round(root.child.h)} > 92% of ${height}`);
  }
  return bad;
}

beforeEach(() => setLang('zh'));

describe('WeChat build lab: the 流派研究 screen fits every state', () => {
  for (const [sizeName, width, height] of SIZES) {
    for (const id of ['recursion', 'supernova', 'pinpoint', 'perpetuum', 'rebound'] as PathId[]) {
      it(`${id} fits ${sizeName} ${width}x${height}`, () => {
        const tree = researchTree(labSave(), { selected: id, result: null }, researchActions, width, height, m);
        expect(misfits(tree, width, height)).toEqual([]);
      });
    }
    it(`a result just home fits ${sizeName}`, () => {
      const tree = researchTree(
        labSave(),
        { selected: 'recursion', result: { id: 'recursion', won: true, star: true, value: 17, timeMs: 15000, record: true } },
        researchActions,
        width,
        height,
        m,
      );
      expect(misfits(tree, width, height)).toEqual([]);
      const texts = labels(tree);
      expect(texts).toContain('试炼通过 · 15.00s · 新纪录');
      expect(texts).toContain('同屏球体（含分裂）  17/16  ★ 已获星标');
    });
  }

  it('the trial button is shut on a closed path, opens with the entry card, and offers a replay once cleared', () => {
    const save = labSave();
    const trialButton = (id: PathId): string | undefined =>
      buttons(researchTree(save, { selected: id, result: null }, researchActions, 420, 760, m)).find(
        (text) => text.startsWith('开始试炼') || text.startsWith('再次试炼'),
      );
    const shut = lockedPath();
    expect(trialButton(shut)).toBe('开始试炼(disabled)');
    // Today's featured trial opens on its own, whichever path that is today.
    expect(trialButton(rotationAt().today.id)).toBe(rotationAt().today.id === 'recursion' ? '再次试炼' : '开始试炼');
    save.records.research.peaks[pathById(shut)!.entry] = 1;
    expect(trialButton(shut)).toBe('开始试炼');
    expect(trialButton('recursion')).toBe('再次试炼');
  });

  it('a path tile answers a tap on its own name, and the track toggle reads the state', () => {
    const picked: PathId[] = [];
    const actions: ResearchActions = { ...researchActions, select: (id) => picked.push(id) };
    const tree = researchTree(labSave(), { selected: 'rebound', result: null }, actions, 420, 760, m);
    for (const text of ['取消追踪', '选择协议', '返回']) expect(buttons(tree)).toContain(text);
    // Pressing the tile's centre lands on the tile itself: its labels bubble to the card.
    const [tile] = tapPanels(tree, upgradeNameById('rebound'));
    expect(tile).toBeDefined();
    expect(hitTest(tree, tile!.x + tile!.w / 2, tile!.y + tile!.h / 2)).toBe(tile);
    fire(tile);
    // The featured chip is today's path.
    const [chip] = tapPanels(tree, '今日轮换 · ');
    fire(chip);
    expect(picked).toEqual(['rebound', rotationAt().today.id]);
    // The tracked path's tile says so, with its record's share of the recipe.
    const [n, total] = pathProgress(pathById('rebound')!, labSave().records.research.peaks);
    expect(labels(tree)).toContain(`追踪中 · ${n}/${total}`);
  });

  it('the reward panel routes into the 融合场: to the earned ability, or to earn it', () => {
    const visits: (PathId | undefined)[] = [];
    const actions: ResearchActions = { ...researchActions, visitArcade: (skill) => visits.push(skill) };
    const earned = researchTree(labSave(), { selected: 'recursion', result: null }, actions, 420, 760, m);
    fire(tapPanels(earned, '★ 装备「万花筒」进入融合场')[0]);
    const locked = researchTree(labSave(), { selected: 'rebound', result: null }, actions, 420, 760, m);
    fire(tapPanels(locked, '☆ 获得星标可解锁融合场能力「全面弹反」')[0]);
    expect(visits).toEqual(['recursion', undefined]);
  });

  it('the rotation line tells today, tomorrow, and lights the ring after three days', () => {
    const save = labSave();
    const plain = labels(researchTree(save, { selected: 'recursion', result: null }, researchActions, 420, 760, m));
    const { today, tomorrow } = rotationAt();
    expect(plain).toContain(`今日轮换 · ${upgradeNameById(today.id)} ›`);
    expect(plain).toContain(`明日 · ${upgradeNameById(tomorrow.id)}`);
    expect(plain).toContain('轮换累计通过 0/3 天点亮星环');
    save.records.research.rotation = { days: 3, last: rotationAt().key };
    const lit = labels(researchTree(save, { selected: 'recursion', result: null }, researchActions, 420, 760, m));
    expect(lit).toContain(`✓ 今日轮换 · ${upgradeNameById(today.id)} ›`);
    expect(lit).toContain('星环已点亮 · 累计 3 天');
  });
});

describe('WeChat build lab: the 融合场 screen fits both tabs', () => {
  for (const [sizeName, width, height] of SIZES) {
    for (const id of ['network', 'twins', 'collapse', 'master', 'starcore', 'coalesce'] as ArcadeId[]) {
      it(`${id} fits ${sizeName} ${width}x${height}`, () => {
        const tree = arcadeTree(labSave(), { selected: id, result: null }, arcadeActions, width, height, m);
        expect(misfits(tree, width, height)).toEqual([]);
      });
    }
    it(`a result just home fits ${sizeName}`, () => {
      const tree = arcadeTree(
        labSave(),
        { selected: 'network', result: { id: 'network', won: true, casts: 4, styles: 2, timeMs: 38000, record: true } },
        arcadeActions,
        width,
        height,
        m,
      );
      expect(misfits(tree, width, height)).toEqual([]);
      const texts = labels(tree);
      expect(texts).toContain('挑战通过 · 38.00s · 新纪录');
      expect(texts).toContain('花式击球 4 次 · 招式 2/3');
    });
  }

  it('the master challenge stays shut until all six stars are in', () => {
    const closed = arcadeTree(labSave(), { selected: 'master', result: null }, arcadeActions, 420, 760, m);
    expect(buttons(closed)).toContain('集齐 6 枚星标开启(disabled)');
    const save = labSave();
    save.records.research.stars = [...PATHS.map((p) => p.id)];
    expect(arcadeOpen(save.records.research, 'master')).toBe(true);
    const open = arcadeTree(save, { selected: 'master', result: null }, arcadeActions, 420, 760, m);
    expect(buttons(open)).toContain('开始挑战');
  });

  it('the fusion tab lists the six fusions and the challenge; the primaries tab the five protocols', () => {
    const combos = labels(arcadeTree(labSave(), { selected: 'network', result: null }, arcadeActions, 420, 760, m));
    for (const fusion of FUSIONS) expect(combos).toContain(arcadeName(fusion.id) + (fusion.id === 'network' ? ' ✓' : ''));
    expect(combos).toContain('三式挑战');
    const drives = labels(arcadeTree(labSave(), { selected: 'starcore', result: null }, arcadeActions, 420, 760, m));
    for (const id of PRIMARIES) expect(drives).toContain(arcadeName(id));
    expect(drives).not.toContain('三式挑战');
    expect(ARCADE_COMBOS).toEqual([...FUSIONS.map((f) => f.id), 'master']);
  });

  it('a stage tile, a tab and the back button each route where they say', () => {
    const picked: string[] = [];
    const actions: ArcadeActions = {
      ...arcadeActions,
      select: (id) => picked.push('select:' + id),
      setGroup: (group) => picked.push('group:' + group),
      back: () => picked.push('back'),
    };
    const tree = arcadeTree(labSave(), { selected: 'starcore', result: null }, actions, 420, 760, m);
    const [tile] = tapPanels(tree, '弧光斩');
    expect(tile).toBeDefined();
    expect(hitTest(tree, tile!.x + tile!.w / 2, tile!.y + tile!.h / 2)).toBe(tile);
    fire(tile);
    fire(tapPanels(tree, '强化融合')[0]);
    press(tree, '返回');
    expect(picked).toEqual(['select:crescent', 'group:combos', 'back']);
  });

  it('a locked skill is a study trip to its path, an earned one a wear toggle', () => {
    const studied: PathId[] = [];
    const worn: PathId[] = [];
    const actions: ArcadeActions = { ...arcadeActions, study: (id) => studied.push(id), equip: (id) => worn.push(id) };
    const tree = arcadeTree(labSave(), { selected: 'network', result: null }, actions, 420, 760, m);
    // The fixture owns 万花筒 (earned) and wears 星爆; the other four are locked.
    for (const id of ['rebound', 'eventhorizon', 'perpetuum', 'pinpoint'] as PathId[]) {
      const tiles = tapPanels(tree, `☆ ${t('arcade.' + id)}`);
      expect(tiles, id).toHaveLength(1);
      fire(tiles[0]);
    }
    fire(tapPanels(tree, `★ ${t('arcade.recursion')}`)[0]);
    fire(tapPanels(tree, `✓ ${t('arcade.supernova')}`)[0]);
    expect(studied).toEqual(['rebound', 'eventhorizon', 'perpetuum', 'pinpoint']);
    expect(worn).toEqual(['recursion', 'supernova']);
    // The head counts the stars; the slots line the worn of the slots there are.
    const texts = labels(tree);
    expect(texts).toContain('★ 2/6');
    expect(texts).toContain('星标能力 1/1');
  });

  it('every stage is a legal preset: a boss level, both its cards in the build, its own protocol', () => {
    for (const id of [...FUSIONS.map((f) => f.id), ...PRIMARIES, 'master'] as ArcadeId[]) {
      const config = arcadeConfig(id);
      expect(config.level % 5, id).toBe(0);
      expect(config.difficulty).toBe('standard');
      const cards = driveById(id)?.upgrades ?? FUSIONS.find((f) => f.id === id)?.pair ?? [];
      for (const card of cards) expect(config.upgrades[card], `${id}:${card}`).toBeGreaterThanOrEqual(1);
    }
    expect(arcadeConfig('starcore').starter).toBe('starcore');
    expect(arcadeConfig('network').starter).toBe('blank');
    expect(trialConfig(PATHS[0]!).upgrades.split).toBeGreaterThanOrEqual(1);
    expect(Object.keys(TRIALS)).toEqual(PATHS.map((p) => p.id));
  });
});

describe('WeChat build lab: the shared preview and labels read the DOM rules', () => {
  it('the menu link shows the tracked path first', () => {
    const preview = researchPreview(labSave());
    expect(preview.path.id).toBe('rebound');
    expect(preview.title).toBe('流派研究 · 动能回收');
    // Locked there, unless the rotation features it today.
    expect(['◇', '▷']).toContain(preview.mark);
    expect(preview.ring).toBe(false);
    expect(preview.line.startsWith('追踪中 · ')).toBe(true);
    expect(preview.line.endsWith('/' + Object.keys(pathById('rebound')!.needs).length)).toBe(true);
  });

  it('untracked, the link offers today\'s featured trial, then an open trial without a clear', () => {
    const save = labSave();
    save.records.research.tracked = null;
    // Recursion is cleared and today's featured trial not yet done: today's is the route.
    expect(researchPreview(save).path.id).toBe(rotationAt().today.id);
    expect(researchPreview(save).line).toContain('今日轮换');
    // Today's done (the rotation remembers): the next open trial without a clear.
    save.records.research.rotation = { days: 3, last: rotationAt().key };
    const next = researchPreview(save);
    expect(next.path.id).toBe('supernova');
    expect(next.mark).toBe('★');
    expect(next.ring).toBe(true);
  });

  it('the debrief preview credits a record that moved while untracked', () => {
    const save = labSave();
    save.records.research.tracked = null;
    const before = { ...save.records.research.peaks, split: 0 };
    const preview = researchPreview(save, {}, before);
    // Recursion's record gained a level of 分裂 this run: that is the path the debrief routes to.
    expect(preview.path.id).toBe('recursion');
    expect(preview.line.startsWith('本局研究 +1 · ')).toBe(true);
    // A tracked goal outranks the record's gain.
    save.records.research.tracked = 'rebound';
    expect(researchPreview(save, {}, before).path.id).toBe('rebound');
  });

  it('the HUD labels read the trial goal and the arcade meter', () => {
    expect(trialLabel('recursion', 17)).toBe('★ 同屏球体（含分裂）  17/16');
    expect(trialLabel('supernova', 12)).toBe('★ 限时（秒）  12/30');
    expect(arcadeName('starcore')).toBe('聚能星球');
    expect(arcadeName('network')).toBe('闪电网络');
    const world = (charge: number, moves: number) =>
      ({ tricks: { charge, moves: new Set(Array.from({ length: moves }, (_, i) => i)) } }) as never;
    expect(arcadeLabel('network', world(2, 0))).toBe('闪电网络 · 花式就绪');
    expect(arcadeLabel('network', world(1, 0))).toBe('闪电网络 · 1/2');
    expect(arcadeLabel('starcore', world(0, 0))).toBe('聚能星球 · 0/2');
    expect(arcadeLabel('master', world(0, 2))).toBe('三式挑战 2/3');
  });

  it('the menu lines count the stars and the day missions', () => {
    expect(arcadeCount(labSave())).toBe('★ 2/6  ›');
    expect(missionsLine(labSave())).toMatch(/^今日任务 {2}\d+\/\d+ {2}›$/);
  });

  it('a primary protocol\'s guide leads with its rule, notes the jets, and ticks its owned upgrades', () => {
    const flare = driveById('flarejet')!;
    const plain = driveGuideLines(flare);
    expect(plain.map((line) => line.lead)).toEqual(['', ...flare.upgrades.map(upgradeNameById)]);
    expect(plain[0]!.rest).toBe(t('drive.jet'));
    const live = driveGuideLines(flare, { wide: 2 });
    expect(live[0]).toEqual({ lead: starterName(flare), rest: ' · ' + starterDesc(flare) });
    expect(live[2]!.lead).toBe('✓ ' + upgradeNameById('wide'));
    // A protocol without jets carries no jet note.
    expect(driveGuideLines(driveById('crescent')!, {})).toHaveLength(3);
  });

  it('the lab link is a stretched tap target, in both sizes', () => {
    let taps = 0;
    const full = labLink(
      { title: '流派研究 · 递归分裂', line: '追踪中 · 下一步 · 分裂 Lv2 · 1/3', sigil: 'recursion', color: 0x58edff, mark: '◇', ring: true },
      () => taps++,
    );
    const compact = labLink(
      { title: '流派研究', line: '', sigil: 'recursion', color: 0x58edff, mark: '★', ring: false },
      () => taps++,
      { compact: true },
    );
    for (const tree of [full, compact]) {
      layoutWidget(tree, 0, 0, 390, m);
      expect(tree.w).toBe(390);
      expect(tree.h).toBeGreaterThan(30);
      expect(hitTest(tree, 195, tree.h / 2)).toBe(tree);
    }
    // A long title wraps rather than pushing the mark off the row.
    const narrow = labLink(
      { title: '流派研究 · 一个很长很长很长很长的流派名字用来换行', line: '追踪中 · 下一步', sigil: 'recursion', color: 0x58edff, mark: '▷', ring: false },
      () => taps++,
      { compact: true },
    );
    layoutWidget(narrow, 0, 0, 170, m);
    expect(narrow.w).toBe(170);
    fire(hitTest(narrow, 85, narrow.h / 2));
    expect(taps).toBe(1);
  });
});

describe('WeChat build lab: the shell writes the DOM panels rules', () => {
  it('tracking toggles, and persists', () => {
    const save = labSave();
    expect(toggleTrack(save, 'recursion')).toBe(true);
    expect(save.records.research.tracked).toBe('recursion');
    expect(toggleTrack(save, 'recursion')).toBe(false);
    expect(save.records.research.tracked).toBeNull();
  });

  it('an earned skill wears to the front of the line within the slots', () => {
    const save = labSave();
    // Three stars: both slots open.
    save.records.research.stars = ['recursion', 'supernova', 'rebound'];
    save.records.research.equipped = ['recursion'];
    equipSkill(save, 'supernova');
    expect(save.records.research.equipped).toEqual(['supernova', 'recursion']);
    equipSkill(save, 'supernova');
    expect(save.records.research.equipped).toEqual(['recursion']);
    // A star never earned changes nothing.
    equipSkill(save, 'pinpoint');
    expect(save.records.research.equipped).toEqual(['recursion']);
  });

  it('two stars keep one slot; the third opens the second', () => {
    const save = defaultSave();
    save.records.research = { ...freshResearch(), stars: ['recursion', 'supernova'] };
    equipSkill(save, 'recursion');
    equipSkill(save, 'supernova');
    // One slot: the later wear takes it.
    expect(save.records.research.equipped).toEqual(['supernova']);
    save.records.research.stars = ['recursion', 'supernova', 'rebound'];
    equipSkill(save, 'recursion');
    expect(save.records.research.equipped).toEqual(['recursion', 'supernova']);
  });
});
