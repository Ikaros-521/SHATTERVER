import { t } from '../core/i18n';
import { storeSave, type SaveData } from '../core/storage';
import { MASTER_GOAL, arcadeBoss, arcadeOpen, type ArcadeId, type ArcadeResult } from '../game/arcade';
import { FUSIONS, TRICK_COLORS } from '../game/fusion';
import { PATHS, skillSlots, validSkills, type PathId } from '../game/research';
import type { World } from '../game/world';
import type { TrickPlay } from '../game/tricks';
import { bossName, upgradeNameById } from '../i18n/content';
import { byId, el, hexCss } from './dom';
import { sigil } from './sigil';

export function arcadeLabel(id: ArcadeId, world: World): string {
  const play = world.tricks!;
  if (id === 'master') return t('arcade.master') + ' ' + play.moves.size + '/' + MASTER_GOAL;
  return t('arcade.' + id) + ' · ' + (play.charge === 2 ? t('arcade.ready') : play.charge + '/2');
}

const CHOICES: ArcadeId[] = [...FUSIONS.map((f) => f.id), 'master'];
const art = (name: string, color: number) =>
  el('img', { alt: '', src: sigil(name, color), draggable: 'false' });

/** Pause and preset selection share the same instructions and paddle colours. */
export function trickGuide(play?: TrickPlay): HTMLElement {
  const moves = (['pierce', 'fan', 'spin'] as const).map((kind) => {
    const key = 'arcade.' + kind + 'Tip';
    return el('span', {
      class: play?.moves.has(kind) ? 'used' : undefined,
      style: 'color:' + hexCss(TRICK_COLORS[kind]),
      'data-i18n': key,
      text: t(key),
    });
  });
  const key = play ? 'arcade.charge' : 'arcade.how';
  return el(
    'div',
    { class: 'arc-learn' },
    el('p', { 'data-i18n': key, text: t(key) }),
    el('div', {}, ...moves),
  );
}

export class ArcadePanel {
  private selected: ArcadeId = 'network';
  private result?: ArcadeResult;

  constructor(
    private readonly save: SaveData,
    private readonly start: (id: ArcadeId) => void,
    private readonly study: (id: PathId) => void,
  ) {}

  open(skill?: PathId, result?: ArcadeResult): void {
    const state = this.save.records.research;
    this.result = result;
    if (result) this.selected = result.id;
    if (skill && state.stars.includes(skill) && !state.equipped.includes(skill)) this.equip(skill);
    this.render();
    byId('screen-arcade').scrollTop = 0;
  }

  private equip(id: PathId): void {
    const state = this.save.records.research;
    state.equipped = state.equipped.includes(id)
      ? state.equipped.filter((x) => x !== id)
      : validSkills(state, [id, ...state.equipped]);
    storeSave(this.save);
  }

  private refocus(name: string): void {
    this.render();
    byId('arc-body')
      .querySelector<HTMLButtonElement>('[data-choice="' + name + '"]')
      ?.focus({ preventScroll: true });
  }

  render(): void {
    const state = this.save.records.research;
    const id = this.selected;
    const panel = byId('arc-body');
    const selected = FUSIONS.find((f) => f.id === id);
    const color = selected?.color ?? 0xffdf7c;
    panel.style.setProperty('--path', hexCss(color));
    byId('arc-tally').textContent = '★ ' + state.stars.length + '/' + PATHS.length;
    const slots = skillSlots(state);
    const cards = CHOICES.map((key) => {
      const f = FUSIONS.find((item) => item.id === key);
      const tint = f?.color ?? 0xffdf7c;
      const hint = f ? f.pair.map(upgradeNameById).join(' + ') : t('arcade.six');
      const picked = key === id;
      return el(
        'button',
        {
          type: 'button',
          class: 'arc-item',
          'aria-pressed': String(picked),
          'data-choice': key,
          style: '--path:' + hexCss(tint),
          onClick: () => {
            this.selected = key;
            this.refocus(key);
          },
        },
        art(f?.pair[0] ?? 'calibration', tint),
        el(
          'span',
          { class: 'lab-copy' },
          el('strong', { text: t('arcade.' + key) + (state.fusionBest[key] ? ' ✓' : '') }),
          el('small', { text: hint }),
        ),
      );
    });
    const skills = PATHS.map((path) => {
      const key = path.id;
      const owned = state.stars.includes(key);
      const worn = state.equipped.includes(key);
      return el(
        'button',
        {
          type: 'button',
          class: 'arc-skill' + (owned ? '' : ' locked'),
          'aria-pressed': owned ? String(worn) : undefined,
          'data-choice': key,
          style: '--path:' + hexCss(path.color),
          onClick: () => {
            if (!owned) {
              this.study(key);
              return;
            }
            this.equip(key);
            this.refocus(key);
          },
        },
        el('strong', { text: (worn ? '✓ ' : owned ? '★ ' : '☆ ') + t('arcade.' + key) }),
        el('span', { text: owned ? t('arcade.' + key + 'Desc') : upgradeNameById(key) + ' ›' }),
      );
    });
    const result = this.result?.id === id ? this.result : undefined;
    const best = state.fusionBest[id];
    const open = arcadeOpen(state, id);
    const objective = t('arcade.target', { name: bossName(arcadeBoss(id)) });
    panel.replaceChildren(
      el('p', { class: 'arc-intro', text: t('arcade.intro') }),
      el(
        'div',
        { class: 'arc-grid' },
        el('div', { class: 'arc-choices' }, ...cards),
        el(
          'div',
          { class: 'arc-detail' },
          el(
            'div',
            { class: 'lab-hero' },
            art(selected?.pair[1] ?? 'overclock', color),
            el(
              'div',
              {},
              el('h3', { text: t('arcade.' + id) }),
              el('p', { text: t('arcade.' + id + 'Desc') }),
            ),
          ),
          trickGuide(),
          el(
            'div',
            { class: 'lab-line' },
            el('h4', { text: t('arcade.slots', { n: state.equipped.length, max: slots }) }),
            el('span', { text: t('arcade.unlocks') }),
          ),
          el('div', { class: 'arc-skills' }, ...skills),
          el(
            'div',
            { class: 'lab-line arc-goal' },
            el('b', { text: objective }),
            best ? el('span', { text: t('research.best', { time: (best / 1000).toFixed(2) }) }) : null,
          ),
          result
            ? el(
                'div',
                { class: 'lab-outcome', role: 'status' },
                el('strong', {
                  text:
                    t(result.won ? 'arcade.won' : 'arcade.lost') +
                    ' · ' +
                    (result.timeMs / 1000).toFixed(2) +
                    's' +
                    (result.record ? ' · ' + t('research.newBest') : ''),
                }),
                el('span', { text: t('arcade.results', { n: result.casts, k: result.styles }) }),
              )
            : null,
          el(
            'div',
            { class: 'lab-actions' },
            el('button', {
              type: 'button',
              class: 'btn',
              disabled: !open,
              text: t(open ? (result ? 'arcade.retry' : 'arcade.play') : 'arcade.six'),
              onClick: () => this.start(id),
            }),
          ),
        ),
      ),
    );
  }
}
