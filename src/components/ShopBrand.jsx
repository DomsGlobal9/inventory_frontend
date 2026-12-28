import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../hooks/useBranding';
import '@fontsource/fraunces/600.css';
import './shop-brand.css';

/**
 * Our logo and the shop's own, taking turns every 3 seconds (the owner, 28 Dec 2026): at the top of the side menu and on
 * "choose your app". `children` is our logo.
 *
 * A shop with no logo, or one whose picture will not open, has its name set like a shop sign in its place (the owner,
 * 28 Dec: "some better font"; a plain name beside a green letter was taken for a fault). Ours is alone until the picture
 * has really loaded. A wide logo stands alone; a square or tall one would be tiny, so the name goes beside it. All the
 * moving is CSS (shop-brand.css): the menu is not drawn again every 3 seconds.
 */
export default function ShopBrand({ children, className = '' }) {
  const { user } = useAuth();
  const { data: branding, isPending } = useBranding();
  const url = branding?.logoUrl || null;
  const name = String(branding?.businessName || user?.shopName || '').trim();
  const [picture, setPicture] = useState(null); // { url, ratio }; ratio 0 when it would not open

  useEffect(() => {
    if (!url) return undefined;
    let here = true;
    const img = new Image();
    // An SVG without a size of its own says 0: taken as square.
    img.onload = () => here && setPicture({ url, ratio: img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1 });
    img.onerror = () => here && setPicture({ url, ratio: 0 });
    img.src = url;
    return () => { here = false; };
  }, [url]);

  const looked = !url || picture?.url === url;
  const ratio = url && looked ? picture.ratio : 0;
  const ready = !isPending && looked && (ratio > 0 || !!name);
  const kind = ratio >= 2 ? 'wide' : ratio > 0 ? 'beside' : 'sign';
  // A short name is written large; a long one on two lines.
  const size = name.length <= 6 ? 'short' : name.length <= 13 ? 'middle' : 'long';

  return (
    <span className={`shop-brand${ready ? ' turns' : ''} ${className}`} data-testid="shop-brand">
      <span className="shop-brand-ours">{children}</span>
      {ready && (
        <span className={`shop-brand-shop ${kind}`}>
          {ratio > 0 && <img src={url} alt={kind === 'wide' || !name ? name || 'Shop logo' : ''} />}
          {kind !== 'wide' && name && <b className={size}>{name}</b>}
        </span>
      )}
    </span>
  );
}
