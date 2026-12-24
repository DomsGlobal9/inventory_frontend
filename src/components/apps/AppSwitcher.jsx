import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronsUpDown, LayoutGrid } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { APP_INFO, appsOf, noteApp } from '../../lib/switchApp';
import Popover from '../common/Popover';
import AppScene from './AppScene';
import { useAppSwitch } from './useAppSwitch';

/**
 * "Switch app", for a person with two or more ScaleEzy apps; nothing for everybody else. It lists only the other apps:
 * the one you are in is no choice (the owner, 23 Dec).
 *   side  on a computer: under the logo, saying which app this is (an icon when the menu is closed to a strip). Its list
 *         is as wide as the button, so it stays inside the side menu (the owner, 25 Dec: it spread out over the page)
 *   menu  on a phone or tablet: the other apps as pictures at the top of the slide-out menu, one tap to open. The owner
 *         looked for it there (23 Dec); four squares in the top bar were read as Dashboard's icon.
 *   bar   on a tablet as well: a button with its words in the top bar. A phone's bar has no room for words.
 */
export default function AppSwitcher({ where, closed = false, onTag }) {
  const { user } = useAuth();
  const apps = appsOf(user);
  const button = useRef(null);
  const [shown, setShown] = useState(false);
  const { open, dialogs } = useAppSwitch();
  // Inventory is open: next time it is the one offered first.
  useEffect(() => { if (where === 'side') noteApp(user?.id, 'inventory'); }, [where, user?.id]);
  if (apps.length < 2 || !apps.includes('inventory')) return null;

  const close = (how) => { setShown(false); if (how?.refocus) button.current?.focus(); };
  const press = () => setShown(s => !s);
  const others = apps.filter(a => a !== 'inventory');
  if (where === 'menu') {
    return (
      <section className="pka-menu" aria-label="Switch app" data-testid="switch-app-menu">
        <h2>Switch app</h2>
        <div className={others.length > 1 ? 'pka-tiles' : 'pka-tiles pka-one'}>
          {others.map(a => (
            <button key={a} type="button" className={`pka-tile pka-${a}`} onClick={() => open(a)} aria-label={`Open ${APP_INFO[a].name}`}>
              <span className="pka-chip"><AppScene app={a} /></span><b>{APP_INFO[a].name}</b>
            </button>
          ))}
        </div>
        {dialogs}
      </section>
    );
  }
  const list = (
    <ul className="pka-list">
      {others.map((a, i) => (
        <li key={a}>
          <button type="button" className={`pka-item pka-${a}`} autoFocus={i === 0} onClick={() => { close(); open(a); }}>
            <span className="pka-chip"><AppScene app={a} /></span>
            <span className="pka-item-words"><b>{APP_INFO[a].name}</b><small>{where === 'side' ? APP_INFO[a].short : APP_INFO[a].line}</small></span>
            {where !== 'side' && <ArrowRight size={19} aria-hidden="true" />}
          </button>
        </li>
      ))}
    </ul>
  );
  const common = { ref: button, type: 'button', onClick: press, 'aria-haspopup': 'dialog', 'aria-expanded': shown, 'data-testid': `switch-app-${where}` };
  return (
    <>
      {where === 'bar' ? (
        <button {...common} className="pka-bar"><LayoutGrid size={18} aria-hidden="true" />Switch app</button>
      ) : (
        <button {...common} className="pka-side" aria-label="Inventory. Switch app" onMouseEnter={onTag?.('Switch app')} onMouseLeave={() => onTag?.(null)} onFocus={onTag?.('Switch app')} onBlur={() => onTag?.(null)}>
          <span className="pka-chip pka-inventory"><AppScene app="inventory" /></span>
          {!closed && <><span className="pka-item-words"><b>Inventory</b><small>Switch app</small></span><ChevronsUpDown size={17} aria-hidden="true" /></>}
        </button>
      )}
      <Popover anchorRef={button} open={shown} onClose={close} label="Switch app" className="pka-box" matchWidth={where === 'side' ? 216 : 0}>{list}</Popover>
      {dialogs}
    </>
  );
}
