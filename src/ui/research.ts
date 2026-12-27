import { t } from '../core/i18n';
import { storeSave, type SaveData } from '../core/storage';
import {
  ORBIT_DAYS,
  PATHS,
  nextUpgrade,
  pathById,
  pathProgress,
  rotationAt,
  suggestPath,
  trialOpen,
  type BuildPath,
  type PathId,
  type ResearchState,
} from '../game/research';
import { TRIALS, trialBoss, trialConfig, type TrialResult } from '../game/trials';
import { UPGRADE_MAP } from '../game/upgrades/defs';
import { bossName, upgradeDescribe, upgradeNameById } from '../i18n/content';
import { byId, el, hexCss } from './dom';
import { sigil } from './sigil';

function mark(p: BuildPath, id: string = p.id): HTMLImageElement {
  return el('img', { src: sigil(id, p.color), alt: '', draggable: 'false' });
}

function status(state: ResearchState, p: BuildPath, featured: BuildPath): string {
  if (state.stars.includes(p.id)) return '★';
  if (state.bestMs[p.id]) return '✓';
  return trialOpen(state, p) || p === featured ? '▷' : '◇';
}

function nextText(path: BuildPath, levels: Record<string, number>): string {
  const id = nextUpgrade(path, levels);
  return id
    ? t('research.next', { name: upgradeNameById(id), n: (levels[id] ?? 0) + 1 })
    : t('research.ready');
}

function goal(id: PathId, value?: number): string {
  return `${t('research.' + id)}  ${value === undefined ? '' : value + '/'}${TRIALS[id].target}`;
}

export function trialLabel(id: PathId, value: number): string {
  return '★ ' + goal(id, value);
}

export class ResearchPanel {
  private selected = PATHS[0];
  private result?: TrialResult;

  constructor(
    private readonly save: SaveData,
    private readonly start: (id: PathId) => void,
    private readonly choose: () => void,
    private readonly visitArcade: (id?: PathId) => void,
  ) {}

  private get state(): ResearchState {
    return this.save.records.research;
  }

  /** Menu and debrief share the same one-tap route preview. */
  preview(button: HTMLElement, build?: Record<string, number>, before?: Record<string, number>): BuildPath {
    const state = this.state;
    const rotation = rotationAt();
    const advanced =
      before &&
      !state.tracked &&
      PATHS.find((p) => pathProgress(p, state.peaks)[0] > pathProgress(p, before)[0]);
    const path = advanced || suggestPath(state, build ?? this.save.records.history[0]?.build);
    const open = trialOpen(state, path) && !state.bestMs[path.id];
    const featured = rotation.today === path && state.rotation.last !== rotation.key;
    const summary = featured
      ? t('research.today')
      : open
        ? t('research.unlocked')
        : nextText(path, state.peaks);
    const label = t('research.title');
    const name = upgradeNameById(path.id);
    const [n, total] = pathProgress(path, state.peaks);
    const added = before ? n - pathProgress(path, before)[0] : 0;
    const note = added > 0 ? t('research.gained', { n: added }) : state.tracked ? t('research.tracking') : '';
    const ring = state.rotation.days >= ORBIT_DAYS;
    button.style.setProperty('--path', hexCss(path.color));
    button.replaceChildren(
      el('span', { class: ring ? 'lab-symbol orbit' : 'lab-symbol' }, mark(path)),
      el(
        'span',
        { class: 'lab-copy' },
        el('strong', { text: `${label} · ${name}` }),
        el('small', { text: [note, summary, `${n}/${total}`].filter(Boolean).join(' · ') }),
      ),
      el('b', { text: status(state, path, rotation.today) + '  ›' }),
    );
    return path;
  }

  open(path?: BuildPath, result?: TrialResult): void {
    this.selected = path ?? suggestPath(this.state, this.save.records.history[0]?.build);
    this.result = result;
    byId('screen-research').scrollTop = 0;
  }

  private toggle(): void {
    const id = this.selected.id;
    this.state.tracked = this.state.tracked === id ? null : id;
    storeSave(this.save);
    this.render();
    byId('lab-track').focus({ preventScroll: true });
  }

  render(): void {
    const state = this.state;
    const path = this.selected;
    const { id, color } = path;
    const tracking = state.tracked === id;
    const { today, tomorrow, key } = rotationAt();
    const { days, last } = state.rotation;
    const ring = days >= ORBIT_DAYS;
    byId('lab-rotation').replaceChildren(
      el('button', {
        type: 'button',
        style: `--path:${hexCss(today.color)}`,
        text: `${last === key ? '✓ ' : ''}${t('research.today')} · ${upgradeNameById(today.id)} ›`,
        onClick: () => {
          this.selected = today;
          this.render();
          byId('lab-rotation').querySelector('button')?.focus({ preventScroll: true });
        },
      }),
      el('span', { text: t('research.tomorrow') + ' · ' + upgradeNameById(tomorrow.id) }),
      el('span', {
        class: 'lab-days',
        text: t(ring ? 'research.lit' : 'research.ring', { n: days, total: ORBIT_DAYS }),
      }),
    );
    const detail = byId('lab-detail');
    detail.style.setProperty('--path', hexCss(color));
    byId('lab-tally').textContent =
      t('research.clearCount', {
        n: Object.keys(state.bestMs).length,
        total: PATHS.length,
      }) + `   ·   ★ ${state.stars.length}`;
    byId('lab-list').replaceChildren(
      ...PATHS.map((p, index) => {
        const [n, total] = pathProgress(p, state.peaks);
        const selected = p.id === id;
        return el(
          'button',
          {
            type: 'button',
            class: 'lab-path',
            style: `--path:${hexCss(p.color)}`,
            'aria-pressed': String(selected),
            'data-path': p.id,
            onClick: () => {
              if (selected) return;
              this.selected = p;
              this.render();
              byId('lab-list').querySelectorAll('button')[index]?.focus({ preventScroll: true });
            },
          },
          mark(p),
          el(
            'span',
            { class: 'lab-copy' },
            el('strong', { text: upgradeNameById(p.id) }),
            el('small', {
              text: (state.tracked === p.id ? t('research.tracking') + ' · ' : '') + `${n}/${total}`,
            }),
            el('i', { style: `--progress:${(n / total) * 100}%` }),
          ),
          el('b', { class: state.stars.includes(p.id) ? 'lab-gold' : '', text: status(state, p, today) }),
        );
      }),
    );

    const unlocked = trialOpen(state, path);
    const earned = state.stars.includes(id);
    const canStart = unlocked || path === today;
    const time = state.bestMs[id];
    const done = this.result?.id === id ? this.result : null;
    const config = trialConfig(path);
    const recipe = Object.entries(path.needs).map(([key, required]) => {
      const level = state.peaks[key] ?? 0;
      return el(
        'li',
        { class: level >= required ? 'lit' : '' },
        mark(path, key),
        el('span', { text: upgradeNameById(key) }),
        el('b', { text: `${level}/${required}${level >= required ? ' ✓' : ''}` }),
      );
    });
    const replay = time || done;
    detail.replaceChildren(
      el(
        'div',
        { class: 'lab-hero' },
        el('span', { class: ring ? 'lab-symbol orbit' : 'lab-symbol' }, mark(path)),
        el(
          'div',
          {},
          el('h3', { text: upgradeNameById(id) }),
          el('p', { html: upgradeDescribe(UPGRADE_MAP[id], 1) }),
        ),
      ),
      el(
        'div',
        { class: 'lab-line' },
        el('h4', { text: t('research.library') }),
        el('button', {
          id: 'lab-track',
          type: 'button',
          'aria-pressed': String(tracking),
          text: t(tracking ? 'research.untrack' : 'research.track'),
          onClick: () => this.toggle(),
        }),
      ),
      el('ol', { class: 'lab-recipe' }, ...recipe),
      el('p', { text: t('research.peaks') + ' ' + t('research.hint') }),
      el(
        'button',
        {
          type: 'button',
          class: 'arc-reward' + (earned ? ' earned' : ''),
          onClick: () => this.visitArcade(earned ? id : undefined),
        },
        el('strong', {
          text:
            (earned ? '★ ' : '☆ ') +
            t(earned ? 'arcade.use' : 'arcade.earn', { name: t('arcade.' + id) }) +
            '  ›',
        }),
        el('span', { text: t('arcade.' + id + 'Desc') }),
      ),
      el(
        'div',
        { class: 'lab-trial' },
        el(
          'div',
          { class: 'lab-line' },
          el('h4', { text: t('research.trial') }),
          time ? el('span', { text: t('research.best', { time: (time / 1000).toFixed(2) }) }) : null,
        ),
        el('p', { text: t('research.rule', { name: bossName(trialBoss(id)) }) }),
        el('p', { class: 'lab-goal', text: '★ ' + goal(id) + (state.stars.includes(id) ? '  ✓' : '') }),
        el('p', {
          class: 'lab-loadout',
          text: Object.entries(config.upgrades)
            .map(([key, n]) => upgradeNameById(key) + (n > 1 ? ' Lv' + n : ''))
            .join(' · '),
        }),
        done
          ? el(
              'div',
              { class: 'lab-outcome', role: 'status' },
              el('strong', {
                text:
                  t(done.won ? 'research.won' : 'research.failed') +
                  ` · ${(done.timeMs / 1000).toFixed(2)}s` +
                  (done.record ? ' · ' + t('research.newBest') : ''),
              }),
              el('span', { text: goal(id, done.value) + (done.star ? '  ★ ' + t('research.star') : '') }),
            )
          : null,
        !unlocked
          ? el('p', {
              class: 'lab-lock',
              text: t(canStart ? 'research.keep' : 'research.unlock', { name: upgradeNameById(path.entry) }),
            })
          : null,
      ),
      el(
        'div',
        { class: 'lab-actions' },
        el('button', {
          type: 'button',
          class: 'btn btn-ghost',
          text: t('research.choose'),
          onClick: this.choose,
        }),
        el('button', {
          type: 'button',
          class: 'btn',
          disabled: !canStart,
          text: t(replay ? 'research.again' : 'research.start'),
          onClick: () => this.start(id),
        }),
      ),
    );
  }

  markDraft(cards: HTMLElement, levels: Record<string, number>, id: string): void {
    const path = pathById(this.state.tracked);
    if (!path || (levels[id] ?? 0) >= (path.needs[id] ?? 0)) return;
    cards.classList.add('lab-needed');
    cards.style.setProperty('--path', hexCss(path.color));
    const label = t('research.tracking') + ' · ' + upgradeNameById(path.id);
    cards.querySelector('.card-level')?.prepend(el('span', { class: 'lab-focus', text: '◇ ' + label }));
    cards.setAttribute('aria-label', cards.getAttribute('aria-label') + ' · ' + label);
  }
}
