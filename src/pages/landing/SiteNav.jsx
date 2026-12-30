import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Menu, X } from 'lucide-react';
import BrandLockup from '../../components/BrandLockup';
import { LOG_IN_URL, REQUEST_ACCESS_URL } from './websiteLinks';

/**
 * The landing page's navigation (redesigned 7 Dec 2026, owner: "if you can redesign the nav bar, do").
 *
 * Full width, Apple-style: clear over the top of the page, frosted glass once the page has scrolled. Logo on the left,
 * the three things to look at in the middle, Log in and Request access on the right. "Products" opens our own menu (never
 * a browser dropdown) with the five ScaleEzy products, each taking you to its part of the page. On a phone: the logo,
 * Request access and a menu button that opens a sheet. It steps aside on the way down and comes back on the way up.
 */
const PRODUCTS = [
  ['ScaleEzy Inventory', 'Every piece counted, on its rack', 'lx-stock'],
  ['ScaleEzy POS', 'The billing counter, with UPI', 'how'],
  ['ScaleEzy Store', 'Your own online store', 'how'],
  ['ScaleEzy Logistics', 'Packed, labelled, shipped', 'how'],
  ['ScaleEzy CRM', 'Customers, points and offers', 'how'],
];

export default function SiteNav({ hidden, scrolled, goTo }) {
  const [menu, setMenu] = useState(false);       // the Products menu (computer)
  const [sheet, setSheet] = useState(false);     // the menu sheet (phone)
  const menuRef = useRef(null);

  // Close the Products menu on a click outside it or Escape; close the phone sheet on Escape.
  useEffect(() => {
    if (!menu && !sheet) return undefined;
    const onDown = (e) => { if (menu && menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
    const onKey = (e) => { if (e.key === 'Escape') { setMenu(false); setSheet(false); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [menu, sheet]);

  const go = (id) => { setMenu(false); setSheet(false); goTo(id); };

  return (
    <nav className={`lx-nav ${scrolled ? 'is-glass' : ''} ${hidden && !menu && !sheet ? 'is-hidden' : ''}`} aria-label="Main">
      <div className="lx-nav-in">
        <Link to="/" className="lx-nav-logo" aria-label="Scaleezy home"><BrandLockup size="md" /></Link>

        <div className="lx-nav-mid">
          <div className="lx-menu" ref={menuRef}>
            <button type="button" className="lx-nav-a" aria-expanded={menu} aria-controls="lx-products-menu" onClick={() => setMenu((v) => !v)}>
              Products <ChevronDown size={15} aria-hidden="true" className={menu ? 'is-up' : ''} />
            </button>
            {menu && (
              <div className="lx-menu-panel" id="lx-products-menu">
                {PRODUCTS.map(([name, line, id]) => (
                  <button key={name} type="button" className="lx-menu-item" onClick={() => go(id)}>
                    <b>{name}</b><span>{line}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="lx-nav-a" onClick={() => go('how')}>How it works</button>
          <button type="button" className="lx-nav-a" onClick={() => go('faq')}>Questions</button>
        </div>

        <div className="lx-nav-end">
          <a href={LOG_IN_URL} className="lx-nav-a lx-nav-login">Log in</a>
          <a href={REQUEST_ACCESS_URL} className="lx-btn sm">Request access</a>
          <button type="button" className="lx-nav-burger" aria-label={sheet ? 'Close menu' : 'Open menu'} aria-expanded={sheet} aria-controls="lx-nav-sheet" onClick={() => setSheet((v) => !v)}>
            {sheet ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {sheet && (
        <div className="lx-sheet-nav" id="lx-nav-sheet">
          <span className="lx-sheet-label">Products</span>
          {PRODUCTS.map(([name, line, id]) => (
            <button key={name} type="button" className="lx-menu-item" onClick={() => go(id)}><b>{name}</b><span>{line}</span></button>
          ))}
          <div className="lx-sheet-more">
            <button type="button" className="lx-nav-a" onClick={() => go('how')}>How it works</button>
            <button type="button" className="lx-nav-a" onClick={() => go('faq')}>Questions</button>
            <a href={LOG_IN_URL} className="lx-nav-a">Log in</a>
          </div>
        </div>
      )}
    </nav>
  );
}
