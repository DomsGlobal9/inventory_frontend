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

/*
 * Escape closes the popup on top (17 Dec 2026, found by the whole-app walk: a dozen popups ignored Escape, and three of
 * them left an invisible layer that blocked the page). Popups that handle Escape themselves (hooks/useDialog, menus)
 * mark the key as handled and are left alone. For the rest this presses the popup's own Close (or Cancel) -- what a
 * person would press -- so its own closing code runs. Typed into, it shakes and says so, like a tap outside.
 */
let escaping = false;
export function escapeClosesPopups() {
  if (escaping || typeof document === 'undefined') return;
  escaping = true;
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.isComposing) return;
    // The popup on top at the moment of the key. Checked again after every other listener has had its turn: one that
    // closed its own popup has called preventDefault, or its popup is gone -- and then the one under it must stay open.
    const openNow = () => [...document.querySelectorAll('[aria-modal="true"], [data-sheet]')].filter(p => p.getClientRects().length);
    const top = openNow().pop();
    if (!top) return;
    setTimeout(() => {
      if (e.defaultPrevented || !top.isConnected || openNow().pop() !== top) return;
      if (top.dataset.typed === '1') {
        top.classList.remove('sheet-nudge');
        void top.offsetWidth;
        top.classList.add('sheet-nudge');
        toast("You've typed something. Save it, or press Cancel to leave without saving.", { id: 'sheet-typed' });
        return;
      }
      const closer = top.querySelector('[aria-label="Close"], [data-close], button[title="Close"]')
        || [...top.querySelectorAll('button')].find(b => /^(Cancel|Close|Done)$/i.test(b.innerText.trim()));
      closer?.click();
    }, 0);
  });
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
