import './ui/styles.css';
import { App } from './app';
import { t } from './core/i18n';
import { SAVE_KEY } from './core/storage';
import { CHECKPOINT_KEY } from './game/checkpoint';
import { prepareMiniTool, xhsStorage } from './xhs/platform';

function retryButton(): HTMLButtonElement {
  const retry = document.createElement('button');
  retry.className = 'btn';
  retry.textContent = t('arcade.retry');
  retry.addEventListener('click', () => location.reload());
  return retry;
}

/** Shown when the game cannot start at all. The player should never have to open the console to learn why. */
function fatal(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const noWebgl = /WebGL2/i.test(message);
  const overlay = document.createElement('div');
  overlay.className = 'fatal';
  overlay.innerHTML = `
    <div class="fatal-title">${t('boot.fatalTitle')} <span>SHATTERVERSE</span></div>
    <h1>${noWebgl ? t('boot.fatalCannotStart') : t('boot.fatalErrored')}</h1>
    <p>${noWebgl ? t('boot.fatalNoWebgl') : t('boot.fatalGeneric')}</p>
    <pre></pre>`;
  (overlay.querySelector('pre') as HTMLElement).textContent = message;
  document.body.replaceChildren(overlay);
  if (__XHS__) overlay.append(retryButton());
  console.error(error);
}

async function main(): Promise<void> {
  const persistent = __XHS__ && (await prepareMiniTool([SAVE_KEY, CHECKPOINT_KEY]));
  const canvas = document.getElementById('gl');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Canvas element is missing.');
  const app = new App(canvas);
  // Keep a record of uncaught problems so automated checks can assert on a clean console.
  window.addEventListener('error', (event) => app.debug.errors.push(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => app.debug.errors.push(event.reason));
  // Debug and automation handle. Dev-only: its grant/start/advance calls could hand a console
  // user a top-of-board score, and the cloud channels have no server-side check to refuse it.
  // Tests and the browser harness run the dev server, where the handle stays.
  if (import.meta.env.DEV) {
    Object.defineProperty(window, '__shatterverse', { value: app.debug, writable: false });
  }
  app.start();
  if (__XHS__) {
    document.getElementById('xhs-boot')?.remove();
    canvas.addEventListener(
      'webglcontextlost',
      () => {
        const overlay = document.createElement('div');
        overlay.className = 'fatal';
        overlay.textContent = t('callouts.contextLostBody');
        const retry = retryButton();
        overlay.append(retry);
        document.body.append(overlay);
        retry.focus();
      },
      { once: true },
    );
    const warn = () => {
      const notice = document.createElement('div');
      notice.className = 'xhs-notice';
      notice.setAttribute('role', 'status');
      notice.textContent = t('boot.temporary');
      document.body.append(notice);
      setTimeout(() => notice.remove(), 5500);
    };
    xhsStorage.onFailure = warn;
    if (!persistent) warn();
  }
}

void main().catch(fatal);
