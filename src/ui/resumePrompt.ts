import type { AudioDirector } from '../audio/director';
import { t } from '../core/i18n';
import { byId, el } from './dom';
import { makeModal, type ModalHandle } from './modal';

/**
 * The resume ask: a small overlay over the main menu that offers to put a checkpointed run back
 * (`game/checkpoint.ts`) — the run an accidental close interrupted. Continue restores it; the
 * other button throws it away for good. A plain menu tool like the tutorial deck, it never joins
 * `ScreenId` and always reports one `onClose`, whatever the player chose, so the menu's overlay
 * queue (release notes, tutorial, nickname ask) can carry on behind it.
 */
export class ResumePrompt {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly body: HTMLElement;
  private readonly go: HTMLButtonElement;
  private readonly drop: HTMLButtonElement;
  private shown = false;
  /** Depth the offered run reached; interpolated into the body line. */
  private level = 1;
  private onClose: (() => void) | null = null;
  /** Tab stays inside the dialog and the menu behind it cannot be triggered while it is up. */
  private modal!: ModalHandle;
  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.code === 'Escape') {
      event.preventDefault();
      this.close(false);
    }
  };

  constructor(
    private readonly audio: AudioDirector,
    /** What either button does to the checkpoint; the prompt itself never touches storage. */
    private readonly actions: { accept(): void; discard(): void },
  ) {
    // The buttons are not on any `data-action` route, so they carry their own click ticks.
    this.go = el('button', { class: 'btn', type: 'button' });
    this.drop = el('button', { class: 'btn btn-ghost', type: 'button' });
    this.go.addEventListener('click', () => this.close(true));
    this.drop.addEventListener('click', () => this.close(false));
    this.title = document.createElement('h2');
    this.body = el('p', { class: 'dialog-sub' });

    this.root = el(
      'section',
      { class: 'screen', hidden: true },
      el(
        'div',
        { class: 'dialog' },
        el('header', { class: 'dialog-head' }, el('div', {}, this.title, this.body)),
        el('footer', { class: 'dialog-foot log-foot' }, el('div', { class: 'tut-nav' }, this.drop, this.go)),
      ),
    );
    byId('ui').append(this.root);
    this.modal = makeModal(this.root);
  }

  /** Offers the resume; `onClose` runs on either exit, so whatever is queued next may open. */
  open(onClose: () => void, level: number): void {
    if (this.shown) return;
    this.shown = true;
    this.level = Math.max(1, Math.floor(level));
    this.onClose = onClose;
    this.retext();
    this.root.hidden = false;
    this.modal.activate();
    document.addEventListener('keydown', this.onKey);
  }

  /** Re-reads the active locale while the ask is visible. */
  applyLanguage(): void {
    if (this.shown) this.retext();
  }

  private retext(): void {
    this.title.textContent = t('resume.title');
    this.body.textContent = t('resume.body', { n: this.level });
    this.go.textContent = t('resume.continue');
    this.drop.textContent = t('resume.discard');
  }

  private close(accept: boolean): void {
    if (!this.shown) return;
    this.shown = false;
    this.root.hidden = true;
    this.modal.deactivate();
    document.removeEventListener('keydown', this.onKey);
    this.audio.ui('uiClick');
    if (accept) this.actions.accept();
    else this.actions.discard();
    this.onClose?.();
    this.onClose = null;
  }
}
