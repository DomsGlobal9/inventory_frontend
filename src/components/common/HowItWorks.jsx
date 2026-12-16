import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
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
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-how-it-works={id} onClick={() => setOpen(true)} className="hiw-btn" aria-label={label}>
        <HelpCircle size={14} aria-hidden="true" /> <span className="hiw-label">{label}</span>
      </button>
      {open && (
        <Dialog title={title} id={id} summary={summary} Icon={Icon} steps={steps} good={good} guide={guide} localize={localize}
          popup={popup} flags={flags} slots={slots} onClose={() => setOpen(false)}>
          {children}
        </Dialog>
      )}
    </>
  );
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
 * React draw that text afresh, which starts the CSS reveal. Nothing plays on opening, only after the first change.
 */
export function useInk(lang) {
  const opened = useRef(lang);
  const changed = useRef(false);
  if (lang !== opened.current) changed.current = true;   // only ever turns on
  return changed.current ? { key: `ink-${lang}`, className: 'hiw-ink' } : { key: 'ink', className: '' };
}

const KIT = {
  H: ({ children }) => <HowItWorks.H>{children}</HowItWorks.H>,
  P: ({ children }) => <HowItWorks.P>{children}</HowItWorks.P>,
  Row: ({ k, v, last }) => <HowItWorks.Row k={k} v={v} last={last} />
};

function Dialog({ title: titleIn, id, summary: summaryIn, Icon, steps, good, guide, localize, popup, flags, slots, onClose, children }) {
  const titleId = useId();
  const ref = useDialog(true, { onClose });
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
    <div className="hiw-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-how-it-works-dialog={id} className="hiw-box" lang={lang}>
        <span className="hiw-grip" aria-hidden="true" />
        <div className="hiw-head">
          {Icon && <span className="hiw-icon" aria-hidden="true"><Icon size={17} /></span>}
          <div key={ink.key} className={ink.className} style={{ flex: 1, minWidth: 0 }}>
            <h2 id={titleId} className="hiw-title">{T.title}</h2>
            {T.summary && <p className="hiw-summary">{T.summary}</p>}
          </div>
          <button type="button" aria-label={chrome(lang, 'close')} onClick={onClose} className="hiw-x"><X size={18} /></button>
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
          <button type="button" className="hiw-ok" onClick={onClose}>{chrome(lang, 'ok')}</button>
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
