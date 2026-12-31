import { t } from '../core/i18n';
import {
  bossName,
  comboTierLabel,
  companionSkillName,
  levelName,
  reactionName,
  tagName,
  upgradeName,
} from '../i18n/content';
import { formatNumber, formatScore } from '../core/math';
import { COMBO_TIME } from '../game/config';
import { hitColor } from '../game/damageColors';
import { groupHits, PLAYER_HIT_KINDS } from '../game/damageLog';
import { COMPANION_MAP, skillOf } from '../game/companions';
import { COMBO_TIERS, REACTIONS } from '../game/levels/definitions';
import type { Session } from '../game/session';
import { hitLabel, hitTipKey } from './causeText';
import { UPGRADE_MAP } from '../game/upgrades/defs';
import { RARITY_INFO, TAG_INFO, upgradeColor } from '../game/upgrades/present';
import type { UpgradeDef } from '../game/upgrades/types';
import { byId, el, hexCss, keep, pop, setText, setWidth } from './dom';
import { BuffBar } from './buffs';
import { sigil } from './sigil';
import { bossPortraitSrc } from './bossPortrait';

/** What the HUD needs from its host: showing and hiding the upgrade tooltip. */
export interface HudHost {
  /** `note` adds a closing line under the rules: what the tile does on the screen showing it. */
  showTooltip(def: UpgradeDef, anchor: HTMLElement, note?: string): void;
  hideTooltip(): void;
}

interface Owned {
  def: UpgradeDef;
  level: number;
}

/**
 * The in-game overlay: lives, level progress (or boss health), crystals, score, the build panel,
 * the combo readout, a stats column and the strip of temporary buffs.
 *
 * It writes straight into fixed DOM nodes and only touches the ones whose values changed, so a
 * frame with three hundred hits costs no more DOM work than an empty one.
 */
export class HUD {
  private readonly root = byId('hud');
  /** Chips for the temporary buffs in force, last of the right-hand column. */
  private readonly buffs = new BuffBar();
  private readonly lives = byId('hud-lives');
  private readonly rally = byId('hud-rally');
  private readonly rallyName = byId('rally-name');
  private readonly rallyAction = byId('rally-action');
  /** 「弹反协议」的充能 pips: invisible until the build owns the card (`#hud-parry`). */
  private readonly parryRow = byId('hud-parry');
  private parrySignature = '';
  private readonly levelCode = byId('hud-level-code');
  private readonly levelName = byId('hud-level-name');
  private readonly progressTrack = byId('hud-progress-track');
  private readonly progress = byId('hud-progress');
  private readonly crystals = byId('hud-crystals');
  private readonly score = byId('hud-score');
  private readonly buildIcons = byId('build-icons');
  private readonly buildEmpty = byId('build-empty');
  private readonly reactions = byId('build-reactions');
  private readonly comboValue = byId('combo-value');
  private readonly comboTier = byId('combo-tier');
  private readonly comboFill = byId('combo-fill');
  private readonly comboBlock = byId('combo');
  private readonly statsList = byId('stats-list');
  private readonly odHint = byId('od-hint');
  /** The companions' badges under the arena's bottom edge: one per companion carried. */
  private readonly companionDock = byId('companion-dock');
  /** The cast ceremony's cut-in: her portrait, flashed once per cast. */
  private readonly companionFlash = byId('companion-flash');
  private companionChips: HTMLElement[] = [];
  /** The clock's last drawn share, per badge: a ring is redrawn only when its percent moves. */
  private chargeDrawn: number[] = [];
  private partySignature = '';
  /** Fires a companion's cast by her place in the party; the app sets it, the badges call it. */
  castCompanion: ((index: number) => void) | null = null;
  /** The cast ceremony: her portrait, flashed once and gone. Null where motion is reduced. */
  private flashTimer: number | null = null;
  private flashReduced =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * Flashes a companion's portrait once: the ceremony of her cast. Her cut-in slides in from the
   * arena's right edge in her own colour, holds a breath, and is gone — long enough to read,
   * far too short to steer by. Skipped where the player asked for reduced motion.
   */
  flashPortrait(id: string, color: number): void {
    if (this.flashReduced) return;
    const host = this.companionFlash;
    const img = host.querySelector('img');
    if (!img) return;
    img.setAttribute('src', bossPortraitSrc(id));
    host.style.setProperty('--c', hexCss(color));
    host.classList.remove('run');
    // Force a reflow so a cast that follows the last one restarts the animation from its head.
    void host.offsetWidth;
    host.classList.add('run');
    if (this.flashTimer !== null) clearTimeout(this.flashTimer);
    this.flashTimer = window.setTimeout(() => {
      host.classList.remove('run');
      this.flashTimer = null;
    }, 900);
  }
  private readonly statsPanel = byId('panel-stats');
  /** Portrait's collapsed pill: one tap opens the full list, its value reads the live DPS. */
  private readonly statsToggle = byId('stats-toggle');
  private readonly statsToggleDps = byId('stats-toggle-dps');
  private statsOpen = false;
  private readonly buildPanel = byId('panel-build');
  /** A character boss's line, shown while she speaks and hidden after a beat. */
  private readonly characterBox = byId('hud-character');
  private readonly characterName = byId('hud-character-name');
  private readonly characterLine = byId('hud-character-line');
  private characterLineUntil = 0;
  private lastCharacterLine = '';
  // ── the shield log (`#panel-log`) ──
  /** The run's hit log, folded to one head line between losses. Never a click target. */
  private readonly logPanel = byId('panel-log');
  private readonly logTaken = byId('log-taken');
  private readonly logLines = byId('log-lines');
  private readonly logTip = byId('log-tip');
  /** Hit count last drawn: the only trigger a rebuild needs. */
  private logHits = -1;
  private logExpanded = false;
  /** When the current expansion folds back to the head line. */
  private logUntil = 0;
  /** Channels the run has already been told how to answer: one tip each, ever. */
  private readonly logTipShown = new Set<string>();
  private logTipFresh = false;
  /** Whether there is room for the log at all (a narrow window without side columns has not). */
  private logRoom = true;

  private readonly text = new Map<HTMLElement, string>();
  private buildSignature = '';
  private reactionSignature = '';
  private comboSignature = '';
  private lastComboPop = 0;
  private maxLivesDrawn = -1;
  private owned = new Set<string>();

  constructor(private readonly host: HudHost) {
    // The portrait pill folds the whole list away; expanded, it rides over the arena, so it is
    // the player's own call when to trade a slice of the field for the numbers.
    this.statsToggle.addEventListener('click', () => {
      this.statsOpen = !this.statsOpen;
      this.statsPanel.classList.toggle('open', this.statsOpen);
      this.statsToggle.setAttribute('aria-expanded', String(this.statsOpen));
      pop(this.statsToggle, 1.06, 130);
    });
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) this.host.hideTooltip();
  }

  /** Relayout hook: panels collapse when there is no room beside the arena. */
  setRoom(buildVisible: boolean, statsVisible: boolean, buffsInline: boolean, logVisible: boolean): void {
    this.buildPanel.hidden = !buildVisible;
    this.statsPanel.hidden = !statsVisible;
    this.buffs.setInline(buffsInline);
    this.logRoom = logVisible;
    // `buffsInline` is exactly "not a portrait screen and the side margin has room": the one
    // signal the companion dock's placement needs — outside the right wall when it stands,
    // inside the arena's bottom corner when it does not.
    document.body.classList.toggle('dock-outside', buffsInline);
  }

  private put(node: HTMLElement, value: string): void {
    if (this.text.get(node) === value) return;
    this.text.set(node, value);
    node.textContent = value;
  }

  /** Refreshes everything from the session. Call once per frame while a run is on screen. */
  update(session: Session, dps: number, now: number, trial?: string): void {
    const world = session.world;
    const run = session.run;

    const rally = world.rally;
    if (rally) {
      const step = rally.beats.length > 1 ? ' ' + (rally.index + 1) + '/' + rally.beats.length : '';
      this.put(this.rallyName, t('log.moves.' + rally.kind) + step);
      this.put(this.rallyAction, t(rally.index > 0 ? 'rally.bonus' : 'rally.' + rally.kind));
      if (this.rally.hidden) this.rally.hidden = false;
    } else if (!this.rally.hidden) this.rally.hidden = true;

    // ── lives ──
    if (this.maxLivesDrawn !== run.maxHp) {
      this.maxLivesDrawn = run.maxHp;
      this.lives.replaceChildren(...Array.from({ length: run.maxHp }, () => el('i', { class: 'pip' })));
    }
    const pips = this.lives.children;
    for (let i = 0; i < pips.length; i++) pips[i]?.classList.toggle('on', i < world.hp);
    this.lives.classList.toggle('critical', world.hp <= 1);

    // ── 「弹反协议」的充能 ──
    // The resource the riposte school spends: pips = charges in hand, the cap = card level.
    // Invisible until the card is owned, so builds without it never see the strip.
    const parryCap = run.stats.riposte;
    if (parryCap > 0) {
      const parrySignature = `${parryCap}|${world.parryCharges}`;
      if (parrySignature !== this.parrySignature) {
        this.parrySignature = parrySignature;
        if (this.parryRow.children.length !== parryCap)
          this.parryRow.replaceChildren(
            ...Array.from({ length: parryCap }, () => el('i', { class: 'pip' })),
          );
        const charges = this.parryRow.children;
        for (let i = 0; i < charges.length; i++)
          charges[i]?.classList.toggle('on', i < world.parryCharges);
      }
      this.parryRow.hidden = false;
    } else if (this.parryRow.hidden === false) {
      this.parryRow.hidden = true;
      this.parrySignature = '';
    }

    // ── level progress, or boss health in the same slot ──
    const boss = world.boss && !world.boss.dead ? world.boss : null;
    this.progressTrack.classList.toggle('is-boss', boss !== null);
    // Wave ticks: only a wave sector's bar is divided, and a boss resets whatever came before it.
    const waves = boss ? 0 : world.level.waves;
    this.progressTrack.dataset.waves = waves > 1 ? String(waves) : '';
    if (waves > 1) this.progressTrack.style.setProperty('--waves', String(waves));
    else this.progressTrack.style.removeProperty('--waves');
    // The swarm's feed has no wall to clear: the bar reads the wave count instead, and the xp
    // clock rides under the name — `brickCount` would run backwards as waves pour in.
    const swarmRun = run.mode === 'swarm';
    this.levelName.classList.toggle('trial-goal', !!trial);
    if (swarmRun) this.progressTrack.dataset.waves = '';
    if (boss) {
      this.put(this.levelCode, trial ? '' : boss.def.en);
      this.put(this.levelName, trial ?? bossName(boss.def));
      this.progressTrack.dataset.phase = boss.enraged ? t('hud.enraged') : t('hud.phase', { n: boss.phase });
      setWidth(this.progress, boss.hp / boss.maxHp);
    } else if (swarmRun) {
      // The feed has no level code to show: its plan is the mode's first one for the whole run.
      this.put(this.levelCode, '');
      this.put(
        this.levelName,
        `${t('hud.waveShort', { n: world.streamWave })} · ${t('hud.xp', { pct: Math.floor(session.xpProgress * 100) })}`,
      );
      this.progressTrack.dataset.phase = '';
      setWidth(this.progress, session.xpProgress);
    } else {
      const plan = world.level;
      this.put(this.levelCode, plan.code);
      // A wave sector counts its waves off next to its name, and its bar spans all of them.
      const wave = waves > 1 ? ` · ${t('hud.wave', { n: plan.wave, total: waves })}` : '';
      this.put(this.levelName, levelName(plan.chapter, plan.name) + wave);
      this.progressTrack.dataset.phase = '';
      const cleared = 1 - world.brickCount() / Math.max(1, world.brickTotal);
      setWidth(this.progress, waves > 1 ? (plan.wave - 1 + cleared) / waves : cleared);
    }

    // ── a character boss: her name and arm gauge in the boss slot, her line in the plate ──
    const char = world.character;
    if (char) {
      // Her words are her own: filed under the name her fight knows her by.
      const who = `characterBoss.${char.def.id}`;
      this.put(this.levelCode, t(`${who}.code`));
      this.put(this.levelName, t(`${who}.name`));
      this.progressTrack.title = t(`${who}.armor`);
      this.progressTrack.dataset.phase = char.state.shielded
        ? t(`${who}.shieldUp`)
        : t('hud.phase', { n: char.state.phase });
      // The gauge reads how much of her is standing, by her parts' weights.
      setWidth(this.progress, char.state.integrity);
      const line = char.state.line;
      // A repeat of the same moment re-pops once the box has gone (a skill cry comes round
      // again); while the box still shows that line, it stays.
      if (line && (line !== this.lastCharacterLine || this.characterBox.hidden)) {
        this.lastCharacterLine = line;
        this.characterLineUntil = now + 3800;
        this.put(this.characterName, t(`${who}.name`));
        this.put(this.characterLine, t(`${who}.lines.${line}`));
        this.characterBox.hidden = false;
        pop(this.characterBox, 1.04, 160);
      } else if (this.characterBox.hidden === false && now > this.characterLineUntil) {
        this.characterBox.hidden = true;
      }
    } else if (this.characterBox.hidden === false) {
      this.characterBox.hidden = true;
      this.lastCharacterLine = '';
    }

    const boost = world.supplyBoost > 0 ? ' ↑' + Math.ceil(world.supplyBoost) : '';
    this.put(this.crystals, formatNumber(run.crystals) + boost);
    this.put(this.score, formatScore(run.score));

    // ── build panel ──
    const signature = Object.entries(run.upgrades)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, level]) => `${id}${level}`)
      .join('|');
    if (signature !== this.buildSignature) {
      this.buildSignature = signature;
      this.rebuildBuild(run.upgrades);
    }
    if (run.reactions.join('|') !== this.reactionSignature) {
      this.reactionSignature = run.reactions.join('|');
      this.reactions.replaceChildren(
        ...keep(
          ...run.reactions.map((id) => {
            const info = REACTIONS.find((r) => r.id === id);
            return info
              ? el('span', { class: 'chip', style: `--c:${hexCss(info.color)}` }, reactionName(info))
              : null;
          }),
        ),
      );
      this.reactions.hidden = run.reactions.length === 0;
    }

    // ── combo ──
    const tier = world.comboTier >= 0 ? COMBO_TIERS[world.comboTier] : null;
    const comboSignature = `${world.comboTier}|${world.odActive}`;
    if (comboSignature !== this.comboSignature) {
      this.comboSignature = comboSignature;
      this.comboBlock.style.setProperty('--tier', tier ? hexCss(tier.color) : 'transparent');
      this.put(this.comboTier, tier ? `${tier.name} · ${comboTierLabel(world.comboTier)}` : '');
    }
    this.put(this.comboValue, String(world.combo));
    setWidth(this.comboFill, world.combo > 0 ? world.comboTimer / COMBO_TIME : 0);
    this.comboBlock.classList.toggle('hot', world.comboTier >= 3);
    this.comboBlock.classList.toggle('idle', world.combo === 0);
    // Scale-punch on change, rate-limited: at hundreds of hits a second the number would only vibrate.
    if (world.combo > 0 && now - this.lastComboPop > 90) {
      this.lastComboPop = now;
      pop(this.comboValue, world.comboTier >= 4 ? 1.22 : 1.12, 130);
    }

    // ── stats ──
    const s = run.stats;
    // The portrait pill keeps the headline number readable even folded away.
    this.put(this.statsToggleDps, formatNumber(dps));
    const mult = (value: number) => `×${value >= 100 ? Math.round(value) : value.toFixed(2)}`;
    const rows: [string, string][] = [
      ['DPS', formatNumber(dps)],
      [t('hud.statAttack'), mult(s.damageMult)],
      [t('hud.statCrit'), `${Math.round(Math.min(1, s.critChance) * 100)}%`],
      [t('hud.statCritMult'), mult(s.critMult)],
      [t('hud.statLuck'), s.luck > 0 ? `+${formatNumber(s.luck)}` : '0'],
      [t('hud.statCrystal'), mult(s.crystalMult)],
      [t('hud.statBalls'), String(world.balls.filter((ball) => ball.alive && !ball.child).length)],
      [
        t('hud.statComboBonus'),
        s.comboDamagePer10 > 0 ? `+${Math.round(world.comboDamageBonus * 100)}%` : '—',
      ],
      [t('hud.statDamage'), formatNumber(run.totalDamage + world.totalDamage)],
    ];
    if (this.statsList.childElementCount !== rows.length) {
      this.statsList.replaceChildren(...rows.map(() => el('div', { class: 'stat' }, el('dt'), el('dd'))));
    }
    rows.forEach(([label, value], i) => {
      const row = this.statsList.children[i];
      const dt = row?.querySelector('dt');
      const dd = row?.querySelector('dd');
      if (dt) setText(dt, label);
      if (dd) setText(dd, value);
    });

    // ── overdrive prompt ──
    const ready = world.energy >= 100 && !world.odActive && world.state === 'playing';
    if (this.odHint.hidden === ready) this.odHint.hidden = !ready;
    this.buffs.setShared(ready);

    // ── the shield log ──
    this.updateLog(run, now);

    // ── companions ──
    this.updateCompanions(world);

    // ── temporary buffs ──
    this.buffs.update(world);
  }

  /**
   * The shield log. Absent until the first loss; after each one it opens for a beat — the newest
   * lines on top, a first-time channel's coping tip under them — then folds back to its head
   * line. Driven off `run.hits.length`, so a frame of hits costs one rebuild and a quiet frame
   * costs one integer compare.
   */
  private updateLog(run: Session['run'], now: number): void {
    const visible = this.logRoom && run.hits.length > 0;
    if (!visible) {
      this.logHits = run.hits.length;
      if (!this.logPanel.hidden) this.logPanel.hidden = true;
      return;
    }
    if (run.hits.length !== this.logHits) {
      this.logHits = run.hits.length;
      this.logUntil = now + 5000;
      this.rebuildLog(run);
      // A channel never met before gets its one tip, read while the lines are open.
      const last = run.hits[run.hits.length - 1];
      const tipKey = last && PLAYER_HIT_KINDS.includes(last.kind) ? hitTipKey(last) : null;
      if (tipKey && !this.logTipShown.has(tipKey)) {
        this.logTipShown.add(tipKey);
        setText(this.logTip, t(tipKey));
        this.logTipFresh = true;
      }
      if (this.logPanel.hidden) this.logPanel.hidden = false;
      pop(this.logPanel, 1.03, 140);
    } else if (this.logPanel.hidden) {
      this.logPanel.hidden = false;
    }
    const expanded = now < this.logUntil;
    if (expanded !== this.logExpanded) {
      this.logExpanded = expanded;
      // Folded, only the head line stays: the count, and nothing over the field.
      this.logLines.style.display = expanded ? '' : 'none';
      if (!expanded) this.logTipFresh = false;
      // The `hidden` attribute beats any inline display, so the fold rides `hidden`, not style.
      this.logTip.hidden = !expanded || !this.logTipFresh;
    }
    // In-run, the per-kind totals are the live count (`run.damageTaken` folds only at a level's end).
    const taken = Object.values(run.takenBy).reduce((sum, n) => sum + (n ?? 0), 0);
    this.put(this.logTaken, t('log.taken', { n: Math.round(taken) }));
  }

  /** The newest losses, newest first, same-source runs folded into one `×n` line each. */
  private rebuildLog(run: Session['run']): void {
    this.logLines.replaceChildren(
      ...groupHits(run.hits)
        .slice(-5)
        .reverse()
        .map(({ rec, count }) =>
          el(
            'li',
            { style: `--c:${hexCss(hitColor(rec.kind))}` },
            el('i', { class: 'dot' }),
            el('span', { class: 'who', text: hitLabel(rec) + (count > 1 ? ` ×${count}` : '') }),
            el('b', { class: 'cost', text: `-${formatNumber(rec.amount * count)}` }),
          ),
        ),
    );
  }

  /**
   * The companions' badges. Rebuilt when the party changes; after that only state is touched —
   * each badge carries the ring of her own clock (`companions.ts`: one clock a companion, never
   * shared), lit when she holds a cast, pulsing while a momentum window is open to cast inside.
   * Rings draw to the percent, so a frame's worth of charge costs no style write at all.
   */
  private updateCompanions(world: Session['world']): void {
    const party = world.party;
    if (party.length === 0) {
      if (!this.companionDock.hidden) this.companionDock.hidden = true;
      document.body.classList.remove('has-party');
      return;
    }
    // Her skill is part of it: a badge names the skill she is carried with, in words.
    const signature = party.map((pick) => `${pick.id}:${pick.auto}:${pick.skill ?? ''}`).join('|');
    if (signature !== this.partySignature) {
      this.partySignature = signature;
      this.buildCompanionDock(party);
    }
    if (this.companionDock.hidden) this.companionDock.hidden = false;
    // While a party is carried the strip under the paddle keeps clear of the badges (`--dock-room`).
    document.body.classList.add('has-party');
    const playing = world.state === 'playing';
    const momentum = playing && world.companionMomentum > 0;
    this.companionChips.forEach((chip, at) => {
      const pick = party[at];
      if (!pick) return;
      const percent = Math.round(world.companionChargeAt(at) * 100);
      if (this.chargeDrawn[at] !== percent) {
        this.chargeDrawn[at] = percent;
        chip.style.setProperty('--charge', String(percent));
      }
      // A cast held because it has nothing to do yet — the clock waiting for a lost shield —
      // keeps its full ring and stays dim, the way a charge still filling does.
      const ready = world.companionReadyAt(at) && playing && !world.companionWaitingAt(at);
      chip.classList.toggle('ready', ready);
      chip.classList.toggle('boost', ready && momentum);
      chip.classList.toggle('self', world.companionFactor(pick.id) < 1);
    });
  }

  private buildCompanionDock(party: Session['world']['party']): void {
    this.companionChips = party.map((pick, at) => {
      const color = COMPANION_MAP[pick.id]?.def.color ?? 0xffffff;
      const chip = el(
        'button',
        {
          class: `companion-chip${pick.auto ? '' : ' manual'}`,
          type: 'button',
          style: `--c:${hexCss(color)}`,
          'aria-label': `${t(`characterBoss.${pick.id}.name`)} · ${companionSkillName(pick.id, skillOf(pick.id, pick).kind)}`,
        },
        el('span', { class: 'chip-ring' }),
        el('img', { src: sigil(`companion:${pick.id}`, color), alt: '', draggable: 'false' }),
        // Her place in the turn order: the key that casts her by hand on a keyboard.
        el('b', { class: 'chip-key', text: String(at + 1) }),
        // Facing herself, half of what she throws is turned away: the badge says so.
        el('i', { class: 'chip-self', text: '½' }),
      );
      chip.addEventListener('click', () => this.castCompanion?.(at));
      return chip;
    });
    this.chargeDrawn = this.companionChips.map(() => -1);
    this.companionDock.replaceChildren(...this.companionChips);
  }

  reset(): void {
    this.statsOpen = false;
    this.statsPanel.classList.remove('open');
    this.statsToggle.setAttribute('aria-expanded', 'false');
    this.buildSignature = '';
    this.parrySignature = '';
    this.parryRow.hidden = true;
    this.parryRow.replaceChildren();
    this.reactionSignature = '';
    this.comboSignature = '';
    this.text.clear();
    this.owned = new Set();
    this.maxLivesDrawn = -1;
    this.odHint.hidden = true;
    this.companionDock.hidden = true;
    this.companionChips = [];
    this.partySignature = '';
    this.characterBox.hidden = true;
    this.lastCharacterLine = '';
    this.characterLineUntil = 0;
    // The log folds away with the run it recorded: empty panel, empty tip, one tip per run anew.
    this.logHits = -1;
    this.logExpanded = false;
    this.logUntil = 0;
    this.logTipShown.clear();
    this.logTipFresh = false;
    this.logPanel.hidden = true;
    this.logLines.replaceChildren();
    this.logLines.style.display = '';
    setText(this.logTip, '');
    this.logTip.hidden = true;
    this.buffs.reset();
    // The signatures alone would leave the last run's chips on screen, since an empty build makes
    // the same '' signature. Clear the panels the signatures feed, so a new run starts bare.
    this.rebuildBuild({});
    this.reactions.replaceChildren();
    this.reactions.hidden = true;
  }

  /** An icon tile for one owned upgrade. Shared by the HUD build panel, the draft's build strip and the results screen. */
  tile(def: UpgradeDef, level: number, interactive: boolean, note?: string): HTMLElement {
    const color = upgradeColor(def.tags, def.rarity);
    const node = el(interactive ? 'button' : 'div', {
      class: 'sigil-tile',
      type: interactive ? 'button' : undefined,
      'data-id': def.id,
      style: `--c:${hexCss(color)};--rarity:${hexCss(RARITY_INFO[def.rarity].color)}`,
      'aria-label': `${upgradeName(def)} Lv${level}`,
    });
    if (level >= def.maxLevel) node.classList.add('maxed');
    node.append(
      el('img', { src: sigil(def.id, color), alt: '', draggable: 'false' }),
      el('b', { class: 'lv' }, String(level)),
    );
    if (interactive) {
      node.addEventListener('pointerenter', () => this.host.showTooltip(def, node, note));
      node.addEventListener('pointerleave', () => this.host.hideTooltip());
      node.addEventListener('focus', () => this.host.showTooltip(def, node, note));
      node.addEventListener('blur', () => this.host.hideTooltip());
    }
    return node;
  }

  /** Upgrades the run owns, strongest first. Used by the results screen. */
  ownedUpgrades(levels: Record<string, number>): Owned[] {
    const owned: Owned[] = [];
    for (const [id, level] of Object.entries(levels)) {
      const def = UPGRADE_MAP[id];
      if (def && level > 0) owned.push({ def, level });
    }
    return owned.sort(
      (a, b) =>
        RARITY_INFO[b.def.rarity].rank - RARITY_INFO[a.def.rarity].rank || a.def.id.localeCompare(b.def.id),
    );
  }

  private rebuildBuild(levels: Record<string, number>): void {
    const previous = this.owned;
    const owned = this.ownedUpgrades(levels);
    const tiles = owned.map(({ def, level }) => {
      const tile = this.tile(def, level, true);
      // A just-acquired upgrade flashes so the eye finds it.
      if (!previous.has(def.id)) tile.classList.add('fresh');
      return tile;
    });
    this.buildIcons.replaceChildren(...tiles);
    this.buildEmpty.hidden = tiles.length > 0;
    this.owned = new Set(owned.map((entry) => entry.def.id));
  }
}

/** Tag chips for an upgrade, used by cards and tooltips. */
export function tagChips(def: UpgradeDef): HTMLElement[] {
  return def.tags.map((tag) => {
    const info = TAG_INFO[tag];
    return el('span', { class: 'chip', style: `--c:${hexCss(info.color)}` }, tagName(tag));
  });
}
