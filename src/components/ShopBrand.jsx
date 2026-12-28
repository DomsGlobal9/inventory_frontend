import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../hooks/useBranding';
import '@fontsource/fraunces/600.css';
import './shop-brand.css';

const TURN = 3000;
const CALM = '(prefers-reduced-motion: reduce)';
const INDIAN = /[\u0900-\u0DFF]/;
const LETTERS = 'Fraunces, "Nirmala UI", Georgia, serif'; // the same list as in shop-brand.css

/**
 * How the shop's name is written when it stands alone: large when short, a step smaller until it fits on one line, and
 * small enough for two lines when it does not. Only a very long name ends in dots. Measured, not guessed from the number
 * of letters: "WOMMWW" is far wider than "SPHL", and lost its last letter. `room` is the widest one line may be, in px.
 */
async function sizeOf(name, room) {
  const indian = INDIAN.test(name), letters = name.replace(/\p{M}/gu, '').length;
  const steps = indian ? (letters <= 6 ? [24, 20, 16] : [20, 16]) : letters <= 6 ? [31, 26, 22, 19, 17] : letters <= 13 ? [22, 19, 17] : [17];
  // The lettering has to be here before it can be measured. If it never comes, the device's own is measured.
  // Without its spaces: a space belongs to every file of the lettering, and all three were fetched for it.
  try { await document.fonts?.load(`600 31px ${LETTERS}`, name.replace(/\s/g, '')); } catch { /* the device's own then */ }
  const pen = document.createElement('canvas').getContext('2d');
  const fits = (px, text) => { pen.font = `600 ${px}px ${LETTERS}`; return pen.measureText(text).width <= room; };
  const one = pen && steps.find(px => fits(px, name));
  if (one) return { name, size: one, lines: 'one' };
  const words = name.split(/\s+/), last = indian ? 15 : steps.at(-1); // two lines: a little smaller, or the top of "Sri" in Telugu is cut
  const twoLines = (px) => words.some((_, i) => i > 0 && fits(px, words.slice(0, i).join(' ')) && fits(px, words.slice(i).join(' ')));
  // It is then held to `room` (maxWidth below): a name a hair too wide would stay on one line, in half the height.
  const two = pen && [last, last - 1, last - 2, last - 3].find(twoLines);
  // Made smaller for two lines, it may fit on one after all. '' is a name too long for both: it ends in dots.
  return { name, size: two || last, lines: two ? (fits(two, name) ? 'one' : 'two') : '' };
}

/**
 * Our logo and the shop's own, taking turns every 3 seconds (the owner, 28 Dec 2026): at the top of the side menu and on
 * "choose your app". `children` is our logo. CRM and POS have the same file: a change here goes to them too.
 *
 * A shop with no logo, or one whose picture will not open, has its name set like a shop sign in its place (the owner,
 * 28 Dec: "some better font"; a plain name beside a green letter was taken for a fault). Ours is alone until the picture
 * has really loaded. A wide logo stands alone; a square or tall one would be tiny, so the name goes beside it.
 *
 * A timer turns them, and nothing runs in between: an animation without an end kept slow computers busy. It rests while the
 * page is hidden. For people who asked for less motion the shop's stands still.
 */
export default function ShopBrand({ children, className = '' }) {
  const { user } = useAuth();
  const { data: branding, isPending } = useBranding();
  const url = branding?.logoUrl || null;
  const name = String(branding?.businessName || user?.shopName || '').trim();
  const [picture, setPicture] = useState(null); // { url, ratio }; ratio 0 when it would not open
  const [sign, setSign] = useState(null); // { name, size, lines }
  const box = useRef(null);
  const [room, setRoom] = useState(0); // the widest one line of the name may be, in px: what the place it stands in has
  const [calm, setCalm] = useState(() => !!window.matchMedia?.(CALM).matches);
  const [theirs, setTheirs] = useState(false); // whose turn it is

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

  useEffect(() => {
    // Nothing to measure while the menu is closed: then the width it has when it is open.
    const measure = () => setRoom(box.current?.clientWidth ? box.current.clientWidth - 14 : 158);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    if (!name || !room) return undefined;
    let here = true;
    sizeOf(name, room).then(s => here && setSign(s));
    return () => { here = false; };
  }, [name, room]);

  useEffect(() => {
    const ask = window.matchMedia?.(CALM), heard = () => setCalm(ask.matches);
    ask?.addEventListener?.('change', heard);
    return () => ask?.removeEventListener?.('change', heard);
  }, []);

  const looked = !url || picture?.url === url;
  const ratio = url && looked ? picture.ratio : 0;
  const ready = !isPending && looked && (ratio > 0 || (!!name && sign?.name === name));
  const kind = ratio >= 2 ? 'wide' : ratio > 0 ? 'beside' : 'sign';

  useEffect(() => {
    if (!ready || calm) return undefined;
    let timer = null;
    const go = () => { clearInterval(timer); timer = document.hidden ? null : setInterval(() => setTheirs(t => !t), TURN); };
    go();
    document.addEventListener('visibilitychange', go);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', go); };
  }, [ready, calm]);

  return (
    <span ref={box} className={`shop-brand${ready ? ' turns' : ''}${ready && (theirs || calm) ? ' theirs' : ''} ${className}`} data-testid="shop-brand">
      <span className="shop-brand-ours">{children}</span>
      {ready && (
        <span className={`shop-brand-shop ${kind}`}>
          {ratio > 0 && <img src={url} alt={kind === 'wide' || !name ? name || 'Shop logo' : ''} />}
          {kind !== 'wide' && name && (
            <b className={`${INDIAN.test(name) ? 'indian' : ''}${kind === 'sign' ? ` ${sign.lines}` : ''}`} style={kind === 'sign' ? { fontSize: sign.size, maxWidth: sign.lines === 'one' ? undefined : room + 8 } : undefined}>{name}</b>
          )}
        </span>
      )}
    </span>
  );
}
