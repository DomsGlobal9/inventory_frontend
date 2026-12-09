import React, { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { HelpCircle, X, BookOpen } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';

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
 * `id` names the button and the pop-up (data-how-it-works / data-how-it-works-dialog) for the robots.
 */
export default function HowItWorks({ title, id, label = 'How it works', summary, icon: Icon, steps, good, guide, children }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-how-it-works={id} onClick={() => setOpen(true)} className="hiw-btn" aria-label={label}>
        <HelpCircle size={14} aria-hidden="true" /> <span className="hiw-label">{label}</span>
      </button>
      {open && (
        <Dialog title={title} id={id} summary={summary} Icon={Icon} steps={steps} good={good} guide={guide} onClose={() => setOpen(false)}>
          {children}
        </Dialog>
      )}
    </>
  );
}

function Dialog({ title, id, summary, Icon, steps, good, guide, onClose, children }) {
  const titleId = useId();
  const ref = useDialog(true, { onClose });
  return createPortal(
    <div className="hiw-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-how-it-works-dialog={id} className="hiw-box">
        <span className="hiw-grip" aria-hidden="true" />
        <div className="hiw-head">
          {Icon && <span className="hiw-icon" aria-hidden="true"><Icon size={17} /></span>}
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id={titleId} className="hiw-title">{title}</h2>
            {summary && <p className="hiw-summary">{summary}</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="hiw-x"><X size={18} /></button>
        </div>
        <div className="hiw-body">
          {steps?.length > 0 && (
            <>
              <p className="hiw-label">Steps</p>
              <ol className="hiw-steps">
                {steps.map((s, i) => (
                  <li key={i}>
                    <span className="hiw-num" aria-hidden="true">{i + 1}</span>
                    <span><b>{s.b}</b>{s.t ? ` ${s.t}` : ''}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
          {good?.length > 0 && (
            <>
              <p className="hiw-label">Good to know</p>
              <ul className="hiw-good">{good.map((g, i) => <li key={i}>{g}</li>)}</ul>
            </>
          )}
          {children}
        </div>
        <div className="hiw-foot">
          {guide
            ? <Link to={guide} className="hiw-guide" onClick={onClose}><BookOpen size={14} aria-hidden="true" /> Read the full guide</Link>
            : <span />}
          <button type="button" className="hiw-ok" onClick={onClose}>Got it</button>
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
