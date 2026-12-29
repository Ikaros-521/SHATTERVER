/**
 * The training ground's screen: pick a boss, a difficulty, an opening protocol and any number of
 * upgrades, then send a run at it — recorded nowhere.
 *
 * The whole panel is built in code rather than static markup so the WeChat package never sees
 * it: the App constructs it only where `__WECHAT__` is false, and dead-code elimination drops
 * this module, its logic and its copy table from that bundle. The Toy build carries the panel —
 * its copy is written to the release-copy red lines. Copy lives in `trainingText.ts`; the rule
 * side lives in `game/training.ts`.
 */

import { t } from '../core/i18n';
import { el, hexCss } from './dom';
import { tr } from './trainingText';
import {
  AMPLIFIER_BUILD,
  TRAINING_LEVELS,
  campaignPicksAt,
  nativeBossIdAt,
  normalizeTrainingConfig,
  randomTrainingBuild,
  trainingBossOptions,
  trainingStarters,
  type TrainingBossOption,
  type TrainingConfig,
  type TrainingSummary,
} from '../game/training';
import { DIFFICULTIES } from '../game/difficulty';
import { COMPANIONS, nextSkill, skillOf, type CompanionSkillKind } from '../game/companions';
import { UPGRADES } from '../game/upgrades/defs';
import { RARITY_ORDER, RARITY_INFO } from '../game/upgrades/present';
import type { UpgradeDef } from '../game/upgrades/types';
import { bossCodexName } from '../game/bossCodex';
import {
  companionSkillDesc,
  companionSkillName,
  difficultyDetail,
  difficultyName,
  rarityName,
  starterDesc,
  starterName,
  upgradeName,
} from '../i18n/content';

/** What the panel needs from the App: the one door out of this screen. */
export interface TrainingHost {
  /** Opens the training run a config describes. The App keeps it unrecorded. */
  startTraining(config: TrainingConfig): void;
  /**
   * The skill the save chose for a companion, where it chose one: what she is carried with here
   * from her first press, before the panel's own pill says otherwise.
   */
  companionSkill?(id: string): CompanionSkillKind | undefined;
}

/** Clicking an already-picked upgrade raises it; at max one more click drops it. */
function nextLevel(now: number, maxLevel: number): number {
  if (now <= 0) return 1;
  return now >= maxLevel ? 0 : now + 1;
}

/** A boss's name as the locale writes it, through the codex's own plates. */
function bossLabel(id: string): string {
  const option = trainingBossOptions().find((one) => one.id === id);
  if (!option) return id;
  return bossCodexName({
    id: option.id,
    kind: option.kind,
    level: option.nativeLevel,
    endlessFrom: null,
    color: option.color,
  });
}

/** Character or lattice, as the codex groups them. */
function kindTag(option: TrainingBossOption): string {
  return option.kind === 'character' ? 'CHARACTER' : 'LATTICE';
}

export class TrainingPanel {
  /** The config as the panel leaves it; a language switch or a reopen keeps every choice. */
  private config: TrainingConfig = normalizeTrainingConfig(null);
  /** True once a boss was clicked by hand; until then the level's own cast follows the level. */
  private bossExplicit = false;
  private summary: TrainingSummary | null = null;
  private readonly levelRow: HTMLElement = el('div', { class: 'diff-row', role: 'group' });
  private readonly bossRow: HTMLElement = el('div', { class: 'diff-row training-boss-row', role: 'group' });
  private readonly bossHint: HTMLElement = el('p', { class: 'diff-detail' });
  private readonly diffRow: HTMLElement = el('div', { class: 'diff-row', role: 'group' });
  private readonly diffDetail: HTMLElement = el('p', { class: 'diff-detail' });
  private readonly starterRow: HTMLElement = el('div', { class: 'sort-row training-starter-row', role: 'group' });
  private readonly partyRow: HTMLElement = el('div', { class: 'sort-row training-starter-row', role: 'group' });
  private readonly buildList: HTMLElement = el('div', { class: 'training-list' });
  private readonly buildHint: HTMLElement = el('p', { class: 'diff-detail' });
  private readonly buildCount: HTMLElement = el('span', { class: 'training-count' });
  /** The build's foot — count and the deal/clear pair — refilled each render so its labels keep up. */
  private readonly buildFoot: HTMLElement = el('div', { class: 'training-build-foot' });
  private readonly summaryHost: HTMLElement = el('div', { class: 'training-summary', hidden: true });
  readonly section: HTMLElement = el('section', { id: 'screen-training', class: 'screen', hidden: true });

  constructor(private readonly host: TrainingHost) {
    this.section.append(this.buildSkeleton());
    // Same container the other screens live in; `ui.show('training')` finds it by id.
    document.getElementById('ui')?.append(this.section);
    this.mountMenuButton();
    this.render();
  }

  /** The panel's static frame; every changing part hangs in a holder `render` refills. */
  private buildSkeleton(): HTMLElement {
    return el(
      'div',
      { class: 'dialog dialog-wide dialog-tall training' },
      el(
        'header',
        { class: 'dialog-head' },
        el('div', { class: 'eyebrow', text: 'TRAINING' }),
        el('h2', { text: tr('title') }),
        el('p', { class: 'dialog-sub', text: tr('sub') }),
      ),
      this.summaryHost,
      el(
        'div',
        { class: 'training-body' },
        this.labeled(tr('level'), this.levelRow),
        this.labeled(tr('boss'), this.bossRow, this.bossHint),
        this.labeled(tr('difficulty'), this.diffRow, this.diffDetail),
        this.labeled(tr('starter'), this.starterRow),
        this.labeled(tr('party'), this.partyRow, el('p', { class: 'diff-detail', text: tr('partyHint') })),
        this.labeled(tr('build'), this.buildHint, this.buildList, this.buildFoot),
      ),
      el(
        'footer',
        { class: 'dialog-foot training-foot' },
        el(
          'button',
          {
            class: 'btn',
            type: 'button',
            onClick: () => this.host.startTraining(normalizeTrainingConfig(this.config)),
          },
          el('span', { text: tr('start') }),
          el('em', { text: 'TRAIN' }),
        ),
        el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': 'back', text: t('common.back') }),
      ),
    );
  }

  private labeled(label: string, ...rest: (Node | string)[]): HTMLElement {
    return el('section', { class: 'training-section' }, el('h3', { class: 'training-label', text: label }), ...rest);
  }

  /** The menu's way in: a row of its own, appended once, wherever the panel is constructed. */
  private mountMenuButton(): void {
    const list = document.querySelector('.menu-list');
    if (!list) return;
    const count = list.querySelectorAll('.menu-item').length;
    list.append(
      el(
        'button',
        { class: 'menu-item', type: 'button', 'data-action': 'training' },
        el('span', { class: 'menu-index', text: String(count + 1).padStart(2, '0') }),
        el('span', { class: 'menu-label' }, el('span', { text: tr('title') }), el('em', { text: 'TRAINING' })),
      ),
    );
  }

  /** Opens the screen: a fresh summary if the App brought one, everything else kept as it was. */
  open(summary: TrainingSummary | null): void {
    if (summary) this.summary = summary;
    this.render();
  }

  /** Rebuilds every changing part; also the language switch's way in. */
  render(): void {
    this.renderSummary();
    this.renderLevels();
    this.renderBosses();
    this.renderDifficulty();
    this.renderStarters();
    this.renderParty();
    this.renderBuild();
  }

  private renderSummary(): void {
    const done = this.summary;
    this.summaryHost.hidden = done === null;
    if (!done) return;
    const state = done.won ? tr('cleared') : tr('failed');
    const stats = [
      `${tr('statTime')} ${done.time.toFixed(1)}s`,
      done.bossLeft !== null ? `${tr('statBoss')} ${Math.round(done.bossLeft * 100)}%` : null,
      `${tr('statShield')} ${done.hp}/${done.maxHp}`,
      tr('levelN', { n: done.level }),
    ].filter((line): line is string => line !== null);
    this.summaryHost.replaceChildren(
      el(
        'div',
        { class: `training-summary-line${done.won ? ' won' : ''}` },
        el('b', { text: `${tr('summaryTitle')} · ${state}` }),
        el('span', { text: `${done.bossName} · ${stats.join(' · ')}` }),
      ),
    );
  }

  private renderLevels(): void {
    this.levelRow.replaceChildren(
      ...TRAINING_LEVELS.map((level) => {
        const selected = level === this.config.level;
        const button = el(
          'button',
          { class: `diff-btn${selected ? ' on' : ''}`, type: 'button', 'aria-pressed': String(selected) },
          el('b', { text: tr('levelN', { n: level }) }),
          el('span', { text: bossLabel(nativeBossIdAt(level)) }),
        );
        button.addEventListener('click', () => {
          if (this.config.level === level) return;
          // Until a boss was chosen by hand, the cast follows the level it stands on.
          this.config = this.bossExplicit
            ? { ...this.config, level }
            : { ...this.config, level, boss: nativeBossIdAt(level) };
          this.render();
        });
        return button;
      }),
    );
  }

  private renderBosses(): void {
    this.bossRow.replaceChildren(
      ...trainingBossOptions().map((option) => {
        const selected = option.id === this.config.boss;
        const button = el(
          'button',
          {
            class: `diff-btn training-boss${selected ? ' on' : ''}`,
            type: 'button',
            style: `--c:${hexCss(option.color)}`,
            'aria-pressed': String(selected),
          },
          el('b', { text: bossLabel(option.id) }),
          el('span', { text: `${tr('levelN', { n: option.nativeLevel })} · ${kindTag(option)}` }),
        );
        button.addEventListener('click', () => {
          if (this.config.boss === option.id) return;
          this.bossExplicit = true;
          this.config = { ...this.config, boss: option.id };
          this.render();
        });
        return button;
      }),
    );
    this.bossHint.textContent = tr('bossHint');
  }

  private renderDifficulty(): void {
    this.diffRow.replaceChildren(
      ...DIFFICULTIES.map((tier) => {
        const selected = tier.id === this.config.difficulty;
        const button = el(
          'button',
          {
            class: `diff-btn${selected ? ' on' : ''}`,
            type: 'button',
            style: `--c:${hexCss(tier.color)}`,
            'aria-pressed': String(selected),
          },
          el('b', { text: difficultyName(tier) }),
          el('span', { text: `${tier.en} · ×${tier.scoreMult}` }),
        );
        button.addEventListener('click', () => {
          if (this.config.difficulty === tier.id) return;
          this.config = { ...this.config, difficulty: tier.id };
          this.render();
        });
        return button;
      }),
    );
    this.diffDetail.textContent = difficultyDetail(this.config.difficulty).join(' · ');
  }

  private renderStarters(): void {
    this.starterRow.replaceChildren(
      ...trainingStarters().map((starter) => {
        const selected = starter.id === this.config.starter;
        const chip = el('button', {
          class: `sort-chip${selected ? ' on' : ''}`,
          type: 'button',
          title: starterDesc(starter),
          'aria-pressed': String(selected),
          text: starterName(starter),
        });
        chip.addEventListener('click', () => {
          if (this.config.starter === starter.id) return;
          this.config = { ...this.config, starter: starter.id };
          this.render();
        });
        return chip;
      }),
    );
  }

  /**
   * The companions' chips: click one to carry her — in click order, three at the most — and
   * again to take her out. A carried one is followed by the pill saying whether she throws on
   * her own or waits for the player, which flips it, and — where she has more than the one
   * skill — by a second pill naming the one she is carried with, which takes the next of hers.
   */
  private renderParty(): void {
    const chips: HTMLElement[] = [];
    for (const companion of COMPANIONS) {
      const at = this.config.companions.findIndex((pick) => pick.id === companion.id);
      const carried = at >= 0;
      const name = bossLabel(companion.id);
      // Carried, with the skill the panel chose for her; not yet, with the one the save did.
      const kept = this.host.companionSkill?.(companion.id);
      const chosen = skillOf(companion.id, this.config.companions[at] ?? { skill: kept });
      const chip = el(
        'button',
        {
          class: `sort-chip${carried ? ' on' : ''}`,
          type: 'button',
          style: `--c:${hexCss(companion.def.color)}`,
          title: `${name} · ${companionSkillDesc(companion.id, chosen.kind)}`,
          'aria-pressed': String(carried),
        },
        el('span', { text: carried ? `${at + 1} ${name}` : name }),
      );
      chip.addEventListener('click', () => {
        const picks = [...this.config.companions];
        if (carried) picks.splice(at, 1);
        else {
          if (picks.length >= 3) return;
          picks.push({ id: companion.id, auto: true, ...(kept ? { skill: kept } : {}) });
        }
        this.config = { ...this.config, companions: picks };
        this.render();
      });
      chips.push(chip);
      if (!carried) continue;
      const auto = this.config.companions[at]?.auto ?? true;
      const mode = el(
        'button',
        {
          class: `sort-chip training-party-mode${auto ? '' : ' manual'}`,
          type: 'button',
          'aria-pressed': String(auto),
          title: t(auto ? 'shop.companion.autoTip' : 'shop.companion.manualTip'),
          text: tr(auto ? 'partyAuto' : 'partyManual'),
        },
      );
      mode.addEventListener('click', () => {
        const picks = this.config.companions.map((pick, i) => (i === at ? { ...pick, auto: !auto } : pick));
        this.config = { ...this.config, companions: picks };
        this.render();
      });
      chips.push(mode);
      const next = nextSkill(companion.id, chosen.kind);
      if (!next) continue;
      const skill = el('button', {
        class: 'sort-chip training-party-skill',
        type: 'button',
        style: `--c:${hexCss(companion.def.color)}`,
        title: t('companion.skillTip'),
        text: companionSkillName(companion.id, chosen.kind),
      });
      skill.addEventListener('click', () => {
        const picks = this.config.companions.map((pick, i) =>
          i === at ? { ...pick, skill: next.kind } : pick,
        );
        this.config = { ...this.config, companions: picks };
        this.render();
      });
      chips.push(skill);
    }
    this.partyRow.replaceChildren(...chips);
  }

  private renderBuild(): void {
    // A build's size is its picks — levels summed — the same count a campaign run owes a sector.
    const picks = Object.values(this.config.upgrades).reduce((sum, level) => sum + level, 0);
    this.buildCount.textContent = tr('buildCount', { n: picks });
    this.buildHint.textContent = tr('buildHint', { n: campaignPicksAt(this.config.level) });
    const groups = RARITY_ORDER.map((rarity) => ({
      rarity,
      cards: UPGRADES.filter((def) => def.rarity === rarity),
    })).filter((group) => group.cards.length > 0);
    this.buildList.replaceChildren(
      ...groups.flatMap(({ rarity, cards }) => [
        el('h4', { class: 'training-rarity', style: `--c:${hexCss(RARITY_INFO[rarity].color)}` }, rarityName(rarity)),
        ...cards.map((def) => this.buildRow(def)),
      ]),
    );
    this.buildFoot.replaceChildren(
      this.buildCount,
      el('button', {
        class: 'sort-chip',
        type: 'button',
        text: tr('buildAmplify'),
        onClick: () => {
          this.config = { ...this.config, upgrades: { ...AMPLIFIER_BUILD } };
          this.renderBuild();
        },
      }),
      el('button', {
        class: 'sort-chip',
        type: 'button',
        text: tr('buildRandom', { n: campaignPicksAt(this.config.level) }),
        onClick: () => this.randomBuild(),
      }),
      el('button', { class: 'sort-chip', type: 'button', text: tr('buildClear'), onClick: () => this.clearBuild() }),
    );
  }

  private buildRow(def: UpgradeDef): HTMLElement {
    const level = this.config.upgrades[def.id] ?? 0;
    const levelBadge = el('span', { class: 'training-card-level' });
    if (level > 0) levelBadge.textContent = `Lv${level}`;
    const row = el(
      'button',
      {
        class: `training-card${level > 0 ? ' on' : ''}`,
        type: 'button',
        style: `--c:${hexCss(RARITY_INFO[def.rarity].color)}`,
        title: `${def.code} · Lv${def.maxLevel}`,
        'aria-pressed': String(level > 0),
      },
      el('span', { class: 'training-card-name', text: upgradeName(def) }),
      levelBadge,
    );
    row.addEventListener('click', () => {
      const next = nextLevel(this.config.upgrades[def.id] ?? 0, def.maxLevel);
      const upgrades = { ...this.config.upgrades };
      if (next <= 0) delete upgrades[def.id];
      else upgrades[def.id] = next;
      this.config = { ...this.config, upgrades };
      this.renderBuild();
    });
    return row;
  }

  /** Clears every picked upgrade, nothing else. */
  private clearBuild(): void {
    this.config = { ...this.config, upgrades: {} };
    this.renderBuild();
  }

  /** Replaces the whole build with a fresh deal at the level's own count; the next press re-deals. */
  private randomBuild(): void {
    this.config = { ...this.config, upgrades: randomTrainingBuild(this.config.level) };
    this.renderBuild();
  }

  applyLanguage(): void {
    this.render();
  }
}
