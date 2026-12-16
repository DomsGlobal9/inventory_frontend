import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { HelpCircle, X, BookOpen } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';
import { POPUP_LANGS, useHelpLang, chrome } from '../../help/popupLang';
import { usePopupWords, PopupBlocks } from '../../help/popups';

/**
 * One "How it works" button and its pop-up, the same on every page (30 Nov 2026, owner: "for all pages like offers or
 * inventory add how it works pop-ups with good UI"; design approved from the mockup):
 *
 *   a brand-tinted header (icon, "How offers work", what the page is for in one line)
 *   Steps -- numbered, because they ARE a sequence
 *   Good to know -- the things people get wrong
 *   footer: "Read the full guide" (the Help Center page) and "Got it"
 *
 * On a phone it slides up from the bottom. Structured content comes from props (see PageHelp + help/pageHelp);
 * a pop-up with its own layout passes children instead (photos, "More about it"), using HowItWorks.H / .P / .Row.
 *
 * In every language (16 Dec 2026): the pop-up opens in the language chosen in the Help Center (help/popupLang.js), with
 * a switch at the top. `localize(lang)` gives the words in that language ({ title, summary, steps, good }, any part
 * may be missing and then stays English). A pop-up with its own layout names its words instead: `popup` (an id in
 * help/popups/en.js), with `flags` for the parts shown only sometimes and `slots` for what the screen draws itself.
 *
 * `id` names the button and the pop-up (data-how-it-works / data-how-it-works-dialog) for the robots.
 */
export default function HowItWorks({ title, id, label = 'How it works', summary, icon: Icon, steps, good, guide, localize, popup, flags, slots, children }) {
  const [from, setFrom] = useState(null);   // where it was opened from; null = closed
  return (
    <>
      <button type="button" data-how-it-works={id} onClick={(e) => setFrom(centreOf(e.currentTarget))} className="hiw-btn" aria-label={label}>
        <HelpCircle size={14} aria-hidden="true" /> <span className="hiw-label">{label}</span>
      </button>
      {from && (
        <Dialog title={title} id={id} summary={summary} Icon={Icon} steps={steps} good={good} guide={guide} localize={localize}
          popup={popup} flags={flags} slots={slots} from={from} onClose={() => setFrom(null)}>
          {children}
        </Dialog>
      )}
    </>
  );
}

/** The middle of the button that opens a pop-up: it grows out of there, and shrinks back into it. */
export const centreOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

/**
 * Opening and closing that flow (16 Dec 2026, owner: "add animation for help popups also while opening"): the box
 * grows out of the button that opened it while the page behind dims (a sheet slides up on a phone), then the words
 * write themselves in; closing shrinks it back into the button. `close` plays the way out, then calls onClose.
 * The pop-up's box takes `className={'... ' + pop.boxClass}`, its backdrop `pop.scrimClass`.
 */
export function usePop(boxRef, from, onClose) {
  const [closing, setClosing] = useState(false);
  // The grow starts only once the button's place is known: the browser fixes an animation's var() values when it
  // starts, so starting first and measuring after made it grow from the middle. Both happen before the first paint.
  const [armed, setArmed] = useState(false);
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (box && from) {
      const r = box.getBoundingClientRect();   // where it lands: its centre does not move while it grows
      box.style.setProperty('--hiw-fx', `${Math.round(from.x - (r.left + r.width / 2))}px`);
      box.style.setProperty('--hiw-fy', `${Math.round(from.y - (r.top + r.height / 2))}px`);
    }
    setArmed(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useRef(onClose);
  latest.current = onClose;
  const close = useCallback(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { latest.current(); return; }
    setClosing(true);
    setTimeout(() => latest.current(), 150);
  }, []);
  return { close, closing, boxClass: !armed ? 'hiw-pop-wait' : closing ? 'hiw-pop closing' : 'hiw-pop', scrimClass: closing ? 'hiw-fade-scrim closing' : 'hiw-fade-scrim' };
}

/**
 * The row of languages at the top of a pop-up (also used by the GST and service pop-ups, which have their own box).
 * The highlight is one bead that glides to the language picked (16 Dec 2026, owner: "creative animation while changing
 * from lang to lang"); it sits still when the pop-up opens and only moves on a change.
 */
export function PopupLangs({ lang, setLang }) {
  const row = useRef(null);
  const [bead, setBead] = useState(null);
  const moved = useRef(false);
  useLayoutEffect(() => {
    const btn = row.current?.querySelector(`[data-lang="${lang}"]`);
    if (!btn) return;
    setBead({ x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight });
    if (moved.current) btn.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [lang]);
  const pick = (code) => { if (code !== lang) { moved.current = true; setLang(code); } };
  return (
    <div ref={row} className="hiw-langs" role="radiogroup" aria-label={chrome(lang, 'language')} data-hiw-langs>
      {bead && (
        <span aria-hidden="true" className={`hiw-bead${moved.current ? ' glide' : ''}`}
          style={{ width: bead.w, height: bead.h, transform: `translate(${bead.x}px, ${bead.y}px)` }} />
      )}
      {POPUP_LANGS.map(l => (
        <button key={l.code} type="button" role="radio" aria-checked={lang === l.code} lang={l.code} data-lang={l.code}
          className={`hiw-lang${lang === l.code ? ' on' : ''}${bead ? ' beaded' : ''}`} onClick={() => pick(l.code)}>{l.name}</button>
      ))}
    </div>
  );
}

/**
 * The words "write themselves in" after a language change: each line of the pop-up is revealed left to right, one
 * after another. `useInk(lang)` gives the key and class for the text that should play it: a new key per language makes
 * React draw that text afresh, which starts the CSS reveal. On opening it plays too, starting once the box has grown
 * in (hiw-ink-open), so opening and changing language move the same way.
 */
export function useInk(lang) {
  const opened = useRef(lang);
  const changed = useRef(false);
  if (lang !== opened.current) changed.current = true;   // only ever turns on
  return changed.current ? { key: `ink-${lang}`, className: 'hiw-ink' } : { key: 'ink', className: 'hiw-ink hiw-ink-open' };
}

const KIT = {
  H: ({ children }) => <HowItWorks.H>{children}</HowItWorks.H>,
  P: ({ children }) => <HowItWorks.P>{children}</HowItWorks.P>,
  Row: ({ k, v, last }) => <HowItWorks.Row k={k} v={v} last={last} />
};

function Dialog({ title: titleIn, id, summary: summaryIn, Icon, steps, good, guide, localize, popup, flags, slots, from, onClose, children }) {
  const titleId = useId();
  const ref = useDialog(true, { onClose: () => pop.close() });   // Escape plays the way out too
  const pop = usePop(ref, from, onClose);
  const [lang, setLang] = useHelpLang();
  const own = usePopupWords(popup, lang);
  const title = own?.title ?? titleIn;
  const summary = own ? own.summary : summaryIn;
  const [words, setWords] = useState(null);
  useEffect(() => {
    let alive = true;
    if (!localize || lang === 'en') { setWords(null); return undefined; }
    Promise.resolve(localize(lang)).then(w => { if (alive) setWords(w || null); }).catch(() => { if (alive) setWords(null); });
    return () => { alive = false; };
  }, [lang, localize]);
  // A translated part is used only when it is whole: same number of steps and lines as the English, nothing blank.
  const whole = (list, en, ok) => (Array.isArray(list) && list.length === (en?.length ?? 0) && list.every(ok) ? list : null);
  const T = {
    title: words?.title || title,
    summary: words?.summary || summary,
    steps: whole(words?.steps, steps, s => s?.b) ?? steps,
    good: whole(words?.good, good, g => g) ?? good
  };
  const body = own
    ? <PopupBlocks blocks={own.blocks} flags={flags} slots={slots} kit={KIT} />
    : (typeof children === 'function' ? children(lang) : children);
  const guideTo = guide && lang !== 'en' ? `${guide}${guide.includes('?') ? '&' : '?'}lang=${lang}` : guide;
  const ink = useInk(lang);
  return createPortal(
    <div className={`hiw-scrim ${pop.scrimClass}`} onClick={(e) => { if (e.target === e.currentTarget) pop.close(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-how-it-works-dialog={id} className={`hiw-box ${pop.boxClass}`} lang={lang}>
        <span className="hiw-grip" aria-hidden="true" />
        <div className="hiw-head">
          {Icon && <span className="hiw-icon" aria-hidden="true"><Icon size={17} /></span>}
          <div key={ink.key} className={ink.className} style={{ flex: 1, minWidth: 0 }}>
            <h2 id={titleId} className="hiw-title">{T.title}</h2>
            {T.summary && <p className="hiw-summary">{T.summary}</p>}
          </div>
          <button type="button" aria-label={chrome(lang, 'close')} onClick={pop.close} className="hiw-x"><X size={18} /></button>
        </div>
        <PopupLangs lang={lang} setLang={setLang} />
        <div className="hiw-body">
          <div key={ink.key} className={ink.className}>
          {T.steps?.length > 0 && (
            <>
              <p className="hiw-label">{chrome(lang, 'steps')}</p>
              <ol className="hiw-steps">
                {T.steps.map((s, i) => (
                  <li key={i}>
                    <span className="hiw-num" aria-hidden="true">{i + 1}</span>
                    <span><b>{s.b}</b>{s.t ? ` ${s.t}` : ''}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
          {T.good?.length > 0 && (
            <>
              <p className="hiw-label">{chrome(lang, 'good')}</p>
              <ul className="hiw-good">{T.good.map((g, i) => <li key={i}>{g}</li>)}</ul>
            </>
          )}
          {body}
          </div>
        </div>
        <div className="hiw-foot">
          {guide
            ? <Link to={guideTo} className="hiw-guide" onClick={onClose}><BookOpen size={14} aria-hidden="true" /> {chrome(lang, 'guide')}</Link>
            : <span />}
          <button type="button" className="hiw-ok" onClick={pop.close}>{chrome(lang, 'ok')}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

HowItWorks.H = ({ children }) => <p className="hiw-label" style={{ marginTop: '16px' }}>{children}</p>;
HowItWorks.P = ({ children }) => <p className="hiw-p">{children}</p>;
HowItWorks.Row = ({ k, v, last }) => (
  <div className="hiw-row" style={last ? { borderBottom: 'none' } : undefined}>
    <span>{k}</span><b>{v}</b>
  </div>
);
