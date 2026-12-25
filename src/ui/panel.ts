/** The panel that menus and results are shown in, on top of the table. */
import type { Sound } from './audio';

let overlay: HTMLElement;
let sound: Sound;

export function initPanel(overlayEl: HTMLElement, s: Sound): void {
  overlay = overlayEl;
  sound = s;
}

export function openPanel(html: string, wide = false): HTMLElement {
  overlay.innerHTML = `<div class="panel${wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  overlay.classList.remove('peek');
  overlay.classList.add('open');
  return overlay.firstElementChild as HTMLElement;
}

export function closePanel(): void {
  overlay.classList.remove('open', 'peek');
  overlay.innerHTML = '';
}

export function on(panel: HTMLElement, selector: string, handler: (el: HTMLElement) => void): void {
  panel.querySelectorAll<HTMLElement>(selector).forEach((el) =>
    el.addEventListener('click', () => {
      sound.unlock();
      sound.select();
      handler(el);
    }),
  );
}

/** Makes text safe to put inside HTML. Names and email addresses are typed by the player. */
export const esc = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
