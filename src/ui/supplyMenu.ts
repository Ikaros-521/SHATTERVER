import { t } from '../core/i18n';
import type { Session } from '../game/session';

export function supplyMenu(session: Session) {
  const w = session.world;
  const n = session.supplyWait;
  const draft = session.phase === 'draft';
  const status = n
    ? w.stream
      ? 'waitWaves'
      : 'waitLevels'
    : !draft && w.state === 'intro'
      ? 'launch'
      : w.stream
        ? 'waves'
        : 'levels';
  const boss = session.supplyBoss;
  const prices = session.supplyPrices;
  return {
    title: t('pause.exchange'),
    balance: '◆ ' + session.run.crystals,
    status: t('pause.' + status, { n }),
    hint:
      draft && !n
        ? w.stream
          ? t('pause.supplyResume')
          : t('pause.supplyLevel', { n: session.supplyLevel }) + ' · ' + t('pause.supplyHint')
        : '',
    items: (['repair', 'boost', 'stop', 'pulse'] as const).map((id) => ({
      text: t('pause.' + (id === 'pulse' && boss ? 'weaken' : id)),
      detail:
        n || (!draft && w.state !== 'playing')
          ? undefined
          : id === 'repair' && session.supplyFull
            ? t('pause.supplyFull')
            : session.run.crystals < prices[id]
              ? t('pause.supplyShort', { n: prices[id] - session.run.crystals })
              : session.canExchange(id)
                ? t('pause.supplyLeft', { n: session.run.crystals - prices[id] })
                : undefined,
      cost: '◆ ' + prices[id],
      disabled: !session.canExchange(id),
      exchange: () => session.exchangeSupply(id),
    })),
  };
}
