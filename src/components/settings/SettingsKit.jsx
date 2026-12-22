import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PageHelp from '../common/PageHelp';
import { useUnsavedWork } from '../../contexts/UnsavedWorkContext';
import usePhone from '../../hooks/usePhone';

/**
 * The pieces every redesigned Settings page is built from (22 Dec 2026, owner: "not like an A4 sheet", then "if any
 * settings pages need a redesign, do those too"). One look everywhere: a title, cards of one-line settings with a
 * switch or a small box on the right, and one "Unsaved changes" bar at the bottom while anything is not saved.
 * Styles: index.css, the .osx-* rules.
 */

/** An on/off switch in the app's look (no native tick box); a real switch to the keyboard and screen readers. */
export function Switch({ on, onChange, disabled, label, id }) {
  return (
    <button type="button" id={id} role="switch" aria-checked={!!on} aria-label={label} disabled={disabled}
      className={`osx-switch${on ? ' on' : ''}`} onClick={() => !disabled && onChange(!on)} />
  );
}

/** One setting: what it is and what it does on the left, its control on the right, a note underneath when it matters. */
export function Row({ title, desc, control, children, sub, off, htmlFor }) {
  return (
    <div className={`osx-row${sub ? ' sub' : ''}${off ? ' off' : ''}`}>
      <div style={{ minWidth: 0 }}>
        <div className="osx-row-t">{htmlFor ? <label htmlFor={htmlFor}>{title}</label> : title}</div>
        {desc ? <div className="osx-row-d">{desc}</div> : null}
      </div>
      <div className="osx-row-c">{control}</div>
      {children ? <div className="osx-row-x">{children}</div> : null}
    </div>
  );
}

/** A small number box with what it counts beside it (₹ before, "months" after). Typing keeps digits and one dot. */
export function NumberBox({ id, value, onChange, before, after, decimals = false, width = 96, disabled, placeholder, label }) {
  return (
    <span className="osx-num">
      {before ? <span className="osx-num-u">{before}</span> : null}
      <input id={id} className="input-field" inputMode={decimals ? 'decimal' : 'numeric'} value={value ?? ''} disabled={disabled}
        aria-label={label} placeholder={placeholder} style={{ width }}
        onChange={(e) => {
          let v = e.target.value.replace(decimals ? /[^\d.]/g : /[^\d]/g, '');
          if (decimals) { const i = v.indexOf('.'); if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, ''); }
          onChange(v);
        }} />
      {after ? <span className="osx-num-u">{after}</span> : null}
    </span>
  );
}

/** A card of settings with a heading. */
export function Section({ title, desc, icon: Icon, children }) {
  return (
    <section className="osx-pane osx-sec">
      {title ? <h3 className="osx-sec-h">{Icon ? <Icon size={17} aria-hidden="true" /> : null}{title}</h3> : null}
      {desc ? <p className="osx-sec-d">{desc}</p> : null}
      <div className="osx-rows">{children}</div>
    </section>
  );
}

/** The page: a title with its help, a line under it, then the cards. */
export function SettingsPage({ title, help, intro, children, dirty, innerRef }) {
  const phone = usePhone();
  return (
    <div ref={innerRef} className={`osx${phone ? ' phone' : ''}`} style={dirty ? { paddingBottom: phone ? 76 : 68 } : undefined}>
      <div className="osx-top">
        <h2>{title}</h2>
        {help ? <PageHelp id={help} /> : null}
      </div>
      {intro ? <p className="osx-intro">{intro}</p> : null}
      <div className="osx-stack">{children}</div>
    </div>
  );
}

/**
 * What was saved against what is on screen. While they differ: closing the tab asks first, leaving through the app
 * asks first, and the Unsaved changes bar shows. `markSaved(next)` after a save; `discard()` puts the saved values back.
 */
export function useUnsaved(form, setForm, what) {
  const [saved, setSaved] = useState(null);
  useEffect(() => { if (form && saved === null) setSaved(JSON.stringify(form)); }, [form, saved]);
  const dirty = !!form && saved !== null && JSON.stringify(form) !== saved;
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useUnsavedWork(dirty, what);
  return {
    dirty,
    markSaved: (next) => setSaved(JSON.stringify(next ?? form)),
    discard: () => { if (saved) setForm(JSON.parse(saved)); }
  };
}

/**
 * The one Save: a flat bar along the bottom of the screen while something is not saved, lined up with the page (not
 * over the side menu, measured so a collapsed menu is followed); on a phone it spans the screen.
 */
export function SaveBar({ show, onSave, onDiscard, saving, disabled, note, anchorRef, saveId = 'settings-save' }) {
  const phone = usePhone();
  const [span, setSpan] = useState(null);
  const own = useRef(null);
  useLayoutEffect(() => {
    if (!show || phone) return undefined;
    const el = anchorRef?.current;
    const measure = () => { if (!el) return; const r = el.getBoundingClientRect(); setSpan({ left: Math.round(r.left), width: Math.round(r.width) }); };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, [show, phone, anchorRef]);
  if (!show) return null;
  return createPortal(
    <div ref={own} className="os-savebar" role="region" aria-label="Unsaved changes" style={{
      position: 'fixed', bottom: 0, zIndex: 60, boxSizing: 'border-box',
      ...(phone || !span ? { left: 0, right: 0 } : { left: span.left, width: span.width }),
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
      padding: phone ? '12px 16px calc(12px + env(safe-area-inset-bottom, 0px))' : '12px 0',
      background: 'var(--bg-card)', borderTop: '1px solid var(--border-light)'
    }}>
      <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', paddingLeft: phone ? 0 : 4, minWidth: 0 }}>
        Unsaved changes
        {note ? <span style={{ display: 'block', fontSize: '12px', fontWeight: 400, color: 'var(--text-secondary)' }}>{note}</span> : null}
      </span>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button type="button" className="btn-secondary" onClick={onDiscard} disabled={saving}>Discard</button>
        <button type="button" id={saveId} className="btn-primary" disabled={saving || disabled} onClick={onSave}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </div>,
    document.body
  );
}
