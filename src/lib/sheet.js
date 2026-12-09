import toast from 'react-hot-toast';

/*
 * Popups (owner 9 Dec: "when I click outside it should go; all popups sliding from the bottom"). The look -- a sheet from
 * the bottom on a phone that slides up, a box in the middle on a computer -- is index.css ("Popups as sheets"), for any
 * panel marked aria-modal="true" or data-sheet. This file is the outside tap.
 *
 * backdropClose: a tap on the dark layer (not inside the popup) closes it -- unless it is busy, or something was typed in
 * it: then the popup gives a small shake and says so, rather than throwing the typing away on a stray tap.
 */
let watching = false;
/** Marks a popup "typed in" on the first keystroke inside it (once for the whole app). */
export function watchTypingInPopups() {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  document.addEventListener('input', (e) => {
    const panel = e.target?.closest?.('[data-sheet], [aria-modal="true"]');
    if (panel) panel.dataset.typed = '1';
  }, true);
}

export function backdropClose(e, close, { busy = false } = {}) {
  if (e && e.target !== e.currentTarget) return;
  if (busy) return;
  const panel = (e?.currentTarget?.querySelector?.('[data-sheet], [aria-modal="true"]'))
    || document.querySelector('[data-sheet][data-typed="1"]');
  if (panel?.dataset?.typed === '1') {
    panel.classList.remove('sheet-nudge');
    void panel.offsetWidth;   // restart the shake
    panel.classList.add('sheet-nudge');
    toast("You've typed something. Save it, or press Cancel to leave without saving.", { id: 'sheet-typed' });
    return;
  }
  close();
}
