import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../hooks/useBranding';
import './shop-brand.css';

/** The first letters of the shop's first two words: what stands in for a logo until the shop adds one. */
const initials = (name) => name.split(/\s+/).map(w => Array.from(w.replace(/[^\p{L}\p{N}]/gu, ''))[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

/**
 * Our logo and the shop's own, taking turns every 3 seconds (the owner, 28 Dec 2026): at the top of the side menu and on
 * "choose your app". `children` is our logo.
 *
 * Ours is shown first and alone until the shop's picture has really loaded, so nothing blank or broken is ever turned to.
 * A shop with no logo, or one whose picture will not open, gets its initials and name. A wide logo stands alone; a square
 * or tall one would be tiny, so the name goes beside it. All the moving is CSS (shop-brand.css): the menu is not drawn
 * again every 3 seconds, and it holds still under the mouse, and for people who asked for less motion.
 */
export default function ShopBrand({ children, className = '' }) {
  const { user } = useAuth();
  const { data: branding, isPending } = useBranding();
  const url = branding?.logoUrl || null;
  const name = String(branding?.businessName || user?.shopName || '').trim();
  const [picture, setPicture] = useState(null); // { url, ratio }, ratio 0 when it would not open

  useEffect(() => {
    if (!url) return undefined;
    let here = true;
    const img = new Image();
    img.onload = () => here && setPicture({ url, ratio: img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1 });
    img.onerror = () => here && setPicture({ url, ratio: 0 });
    img.src = url;
    return () => { here = false; };
  }, [url]);

  const looked = !url || picture?.url === url;
  const ratio = url && looked ? picture.ratio : 0;
  const ready = !isPending && looked && (ratio > 0 || !!name);
  const wide = ratio >= 2;

  return (
    <span className={`shop-brand${ready ? ' turns' : ''} ${className}`} data-testid="shop-brand">
      <span className="shop-brand-ours">{children}</span>
      {ready && (
        <span className={`shop-brand-shop${wide ? ' wide' : ''}`}>
          {ratio > 0
            ? <img src={url} alt={wide || !name ? name || 'Shop logo' : ''} />
            : <span className="shop-brand-letters" aria-hidden="true">{initials(name) || name.slice(0, 1)}</span>}
          {!wide && name && <b>{name}</b>}
        </span>
      )}
    </span>
  );
}
