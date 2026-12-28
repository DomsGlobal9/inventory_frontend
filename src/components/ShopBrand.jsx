import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../hooks/useBranding';
import './shop-brand.css';

/**
 * Our logo and the shop's own, taking turns every 3 seconds (the owner, 28 Dec 2026): at the top of the side menu and on
 * "choose your app". `children` is our logo.
 *
 * Only a real logo takes a turn. A shop with none, or one whose picture will not open, keeps ours standing still: its
 * initials and name in the logo's place were tried, and the owner took them for a fault (28 Dec). Ours is alone until the
 * picture has really loaded. A wide logo stands alone; a square or tall one would be tiny, so the shop's name goes beside
 * it. All the moving is CSS (shop-brand.css): the menu is not drawn again every 3 seconds.
 */
export default function ShopBrand({ children, className = '' }) {
  const { user } = useAuth();
  const { data: branding } = useBranding();
  const url = branding?.logoUrl || null;
  const name = String(branding?.businessName || user?.shopName || '').trim();
  const [picture, setPicture] = useState(null); // { url, ratio } of the picture that has loaded

  useEffect(() => {
    if (!url) return undefined;
    let here = true;
    const img = new Image();
    // An SVG without a size of its own says 0: taken as square.
    img.onload = () => here && setPicture({ url, ratio: img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1 });
    img.src = url;
    return () => { here = false; };
  }, [url]);

  const ready = !!url && picture?.url === url;
  const wide = ready && picture.ratio >= 2;

  return (
    <span className={`shop-brand${ready ? ' turns' : ''} ${className}`} data-testid="shop-brand">
      <span className="shop-brand-ours">{children}</span>
      {ready && (
        <span className={`shop-brand-shop${wide ? ' wide' : ''}`}>
          <img src={url} alt={wide || !name ? name || 'Shop logo' : ''} />
          {!wide && name && <b>{name}</b>}
        </span>
      )}
    </span>
  );
}
