import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronsUpDown, LayoutGrid } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { APP_INFO, appsOf, noteApp } from '../../lib/switchApp';
import Popover from '../common/Popover';
import BottomSheet from '../common/BottomSheet';
import AppScene from './AppScene';
import { useAppSwitch } from './useAppSwitch';

/**
 * "Switch app", for a person with two or more ScaleEzy apps; nothing for everybody else.
 *   side  on a computer: under the logo, saying which app this is (an icon when the menu is closed to a strip)
 *   bar   on a phone or tablet: a button in the top bar. A phone opens it from the bottom, near the thumb.
 */
export default function AppSwitcher({ where, closed = false, onTag }) {
  const { user } = useAuth();
  const apps = appsOf(user);
  const button = useRef(null);
  const [shown, setShown] = useState(null); // 'box' | 'sheet'
  const { open, dialogs } = useAppSwitch();
  // Inventory is open: next time it is the one offered first.
  useEffect(() => { if (where === 'side') noteApp(user?.id, 'inventory'); }, [where, user?.id]);
  if (apps.length < 2 || !apps.includes('inventory')) return null;

  const close = (how) => { setShown(null); if (how?.refocus) button.current?.focus(); };
  const press = () => setShown(s => (s ? null : window.matchMedia('(max-width: 640px)').matches ? 'sheet' : 'box'));
  const list = (
    <ul className="pka-list">
      {apps.map((a, i) => (
        <li key={a}>
          <button type="button" className={`pka-item pka-${a}`} aria-current={a === 'inventory' ? 'true' : undefined} autoFocus={i === 0 && shown === 'box'}
            onClick={() => { close(); if (a !== 'inventory') open(a); }}>
            <span className="pka-chip"><AppScene app={a} /></span>
            <span className="pka-item-words"><b>{APP_INFO[a].name}</b><small>{a === 'inventory' ? 'You are here' : APP_INFO[a].line}</small></span>
            {a === 'inventory' ? <Check size={19} aria-hidden="true" /> : <ArrowRight size={19} aria-hidden="true" />}
          </button>
        </li>
      ))}
    </ul>
  );
  const common = { ref: button, type: 'button', onClick: press, 'aria-haspopup': 'dialog', 'aria-expanded': !!shown, 'data-testid': `switch-app-${where}` };
  return (
    <>
      {where === 'bar' ? (
        <button {...common} className="btn-icon pka-bar" aria-label="Switch app" title="Switch app"><LayoutGrid size={20} /></button>
      ) : (
        <button {...common} className="pka-side" aria-label="Inventory. Switch app" onMouseEnter={onTag?.('Switch app')} onMouseLeave={() => onTag?.(null)} onFocus={onTag?.('Switch app')} onBlur={() => onTag?.(null)}>
          <span className="pka-chip pka-inventory"><AppScene app="inventory" /></span>
          {!closed && <><span className="pka-item-words"><b>Inventory</b><small>Switch app</small></span><ChevronsUpDown size={17} aria-hidden="true" /></>}
        </button>
      )}
      <Popover anchorRef={button} open={shown === 'box'} onClose={close} label="Switch app" className="pka-box">{list}</Popover>
      {shown === 'sheet' && <BottomSheet title="Switch app" onClose={close}>{list}</BottomSheet>}
      {dialogs}
    </>
  );
}
