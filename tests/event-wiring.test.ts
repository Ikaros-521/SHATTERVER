import { describe, expect, it } from 'vitest';
import directorSrc from '../src/audio/director.ts?raw';
import fxSrc from '../src/render/fx.ts?raw';
import appSrc from '../src/app.ts?raw';
import hudSrc from '../src/ui/hud.ts?raw';
import indexSrc from '../index.html?raw';

/**
 * The event-wiring audit: every world event a player should *feel* must reach a subscriber.
 *
 * This is a source scan, not a behaviour test — the behavioural half lives in
 * `tests/audio.test.ts` (the director boot headlessly; the FX layer and the app do not). The
 * scan exists because the wiring rots quietly: an event emitted but never subscribed is a
 * moment the player never sees or hears, and nothing else in the suite fails when one goes
 * dark. Nine events sat exactly that way until 2026-12-09.
 */

describe('event wiring audit', () => {
  // Everything here once shipped silent. New world events that carry a felt moment belong on
  // these lists when they are added.
  const audible = [
    'portal',
    'shieldHit',
    'pierce',
    'companionReady',
    'comboLost',
    'secondWind',
    'summon',
    'echo',
    'split',
  ];

  it.each(audible)('%s reaches the audio director', (event) => {
    expect(directorSrc).toContain(`on('${event}'`);
  });

  // The three with a spatial story reach the FX layer too.
  const visible = ['portal', 'shieldHit', 'pierce'];
  it.each(visible)('%s reaches the FX layer', (event) => {
    expect(fxSrc).toContain(`on('${event}'`);
  });

  it('a character boss falls with the lattice boss fanfare, not a quiet bell', () => {
    // The defeat moment routes through `bossDie` (director) and the camera's send-off (fx),
    // and the app announces it in the lattice boss's own banner voice.
    expect(directorSrc).toContain("moment === 'defeated'");
    expect(fxSrc).toContain("moment === 'defeated'");
    expect(appSrc).toContain("moment !== 'defeated'");
  });

  it('a perfect block is told apart from a plain stop', () => {
    expect(fxSrc).toMatch(/onBulletPop\(e\.x, e\.y, e\.blocked, e\.perfect\)/);
  });

  it('the riposte charges are visible to the HUD', () => {
    expect(hudSrc).toContain('parryCharges');
    expect(indexSrc).toContain('hud-parry');
  });

  it('the touch pause pill ships without a hidden attribute', () => {
    // The stylesheet governs the pill's whole life: display:none by default, flex under a coarse
    // pointer while data-screen is 'play'. A `hidden` attribute here would win over that rule
    // (`[hidden] { display: none !important }`) — which is how the pill spent its whole life
    // invisible. The markup must keep leaving it to the stylesheet.
    expect(indexSrc).not.toMatch(/id="pause-btn"[^>]*\shidden[\s>]/);
  });
});
