import React from 'react';
import { MoreHorizontal, X } from 'lucide-react';
import usePhone from '../../hooks/usePhone';

/**
 * The page's secondary buttons (Export, Import…). On a computer they sit in the row as before. On a phone they
 * stacked one under another and pushed the list below the fold (owner 9 Dec: "cluttering UI"), so there they are
 * one "More" button that opens them as big tiles in a sheet from the bottom, like All shelf tasks.
 *   items: [{ key, label, icon: Icon, onClick, disabled, hint, danger, className }]  (leave out the ones this person may not use)
 *   label: the phone button's word ("More", "Actions"). One action alone is shown as itself, never behind a sheet.
 *   forName: what the button belongs to, when a page has one per row ("PRD-000001-RED-FREESIZE"), so each says whose it
 *   is (17 Dec 2026, the whole-app walk: every Inventory row's button was "More · 3" to a screen reader).
 */
export default function MoreActions({ items, title = 'More actions', buttonClass = 'btn-secondary', label = 'More', forName }) {
  const phone = usePhone();
  const [show, setShow] = React.useState(false);
  const list = items.filter(Boolean);
  React.useEffect(() => {
    if (!show) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setShow(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [show]);
  if (!list.length) return null;

  if (!phone || list.length === 1) {
    return list.map(({ key, label, icon: Icon, onClick, disabled, data, className, danger }) => (
      <button key={key} type="button" className={className ?? (danger ? 'btn-danger' : buttonClass)} style={{ display: 'flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }} onClick={onClick} disabled={disabled} {...(data ?? {})}>
        {Icon && <Icon size={16} />}{label}
      </button>
    ));
  }
  return (
    <>
      <button type="button" className={`${buttonClass} ma-btn`} aria-haspopup="dialog" aria-expanded={show} onClick={() => setShow(true)}
        aria-label={forName ? `${label} for ${forName}` : undefined}>
        <MoreHorizontal size={16} /> {label} · {list.length}
      </button>
      {show && (
        <div className="ma-back" onClick={() => setShow(false)}>
          <div className="ma-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
            <div className="ma-grip" aria-hidden="true" />
            <h2>{title}<button type="button" className="ma-x" aria-label="Close" onClick={() => setShow(false)}><X size={18} /></button></h2>
            <div className="ma-tiles">
              {list.map(({ key, label, icon: Icon, onClick, disabled, hint, data, danger }) => (
                <button key={key} type="button" className={`ma-tile${danger ? ' danger' : ''}`} disabled={disabled} {...(data ?? {})}
                  onClick={() => { setShow(false); onClick?.(); }}>
                  {Icon && <Icon size={22} />}
                  <span>{label}</span>
                  {hint && <small>{hint}</small>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
