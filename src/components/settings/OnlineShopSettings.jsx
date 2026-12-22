import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, Link } from 'react-router-dom';
import { Globe, Check, Loader2, ExternalLink, Copy, Share2, Printer, ShoppingBag, UserRound, Palette, Truck, Image as ImageIcon, BadgeCheck, ChevronRight, ChevronLeft } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { useOnlineShop, useChooseShopAddress, useSaveOnlineShop, useSetShopOpen, useShopPayments } from '../../hooks/useOnlineShop';
import ShopBanners from './ShopBanners';
import ShopIcon from './ShopIcon';
import TickWarning from '../common/TickWarning';
import PageHelp from '../common/PageHelp';
import { CreditDialog } from '../supplierCredit/shared';
import { useLocationContext } from '../../contexts/LocationContext';
import { useUnsavedWork } from '../../contexts/UnsavedWorkContext';
import usePhone from '../../hooks/usePhone';
import { useWhatsAppOverview } from '../../hooks/useWhatsApp';
import { useLoyaltySettings } from '../../hooks/useLoyalty';

/**
 * Settings -> Online shop (redesigned 22 Dec 2026, owner: "too messy... not like an A4 sheet").
 *
 * It was one long column of eight cards with Save floating in the middle and "Open your shop" at the very bottom. Now:
 *   - a status header first: the address, open or not, what is still missing, and Preview / Share / Open;
 *   - one part at a time: a side menu on a computer; on a phone a list (each line says what is set) opening one part;
 *   - each setting one row with a switch; the payment ways sit under "Take orders";
 *   - sharing (link, WhatsApp, the printable code) in a pop-up from Share;
 *   - one "Unsaved changes" bar at the bottom while anything is not saved.
 * Every setting, rule and warning of the old page is kept; only where things are changed.
 *
 * The address is the part to be careful with: once the shop has been open on an address it is kept for good, so the
 * box stops being editable after the first opening.
 */

const PARTS = [
  { key: 'address', title: 'Web address', icon: Globe },
  { key: 'look', title: 'Look', icon: Palette },
  { key: 'orders', title: 'Orders & payment', icon: ShoppingBag },
  { key: 'delivery', title: 'Delivery', icon: Truck },
  { key: 'accounts', title: 'Customer accounts', icon: UserRound },
  { key: 'banners', title: 'Banners', icon: ImageIcon },
  { key: 'details', title: 'Your details', icon: BadgeCheck }
];
// Old links (?part=os-orders) still land on their part.
const OLD_PART = { 'os-orders': 'orders', 'os-accounts': 'accounts', 'os-banners': 'banners', 'os-share': 'share' };

const label = { display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' };
const hint = { fontSize: '12.5px', color: 'var(--text-secondary)', margin: '4px 0 0' };

/** An on/off switch drawn in the app's look (no native tick box), a real switch to the keyboard and screen readers. */
function Switch({ on, onChange, disabled, label: name }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={name} disabled={disabled}
      className={`osx-switch${on ? ' on' : ''}`} onClick={() => !disabled && onChange(!on)} />
  );
}

/** One setting: what it is and what it does on the left, its control on the right, a note underneath when it matters. */
function Row({ title, desc, control, children, sub, off }) {
  return (
    <div className={`osx-row${sub ? ' sub' : ''}${off ? ' off' : ''}`}>
      <div style={{ minWidth: 0 }}>
        <div className="osx-row-t">{title}</div>
        {desc ? <div className="osx-row-d">{desc}</div> : null}
      </div>
      <div className="osx-row-c">{control}</div>
      {children ? <div className="osx-row-x">{children}</div> : null}
    </div>
  );
}

export default function OnlineShopSettings() {
  const { data: shop, isLoading } = useOnlineShop();
  // Whether the shop's WhatsApp is linked: it sends the code customers prove their number with.
  const { data: whatsapp, isSuccess: whatsappReady } = useWhatsAppOverview();
  const whatsappLinked = whatsapp?.account?.status === 'CONNECTED';
  const { locations } = useLocationContext();
  const chooseAddress = useChooseShopAddress();
  const save = useSaveOnlineShop();
  // Whether the shop's Razorpay account can take real money right now -- the server's answer.
  const { data: payments } = useShopPayments();
  const payReady = !!payments?.readyForCustomers;
  const upiReady = !!shop?.upiReady;
  const upiWay = shop?.upiWay ?? 'DIRECT';
  const toPayments = <Link to="/settings?section=PAYMENTS">Settings → Payments</Link>;
  const setOpen = useSetShopOpen();
  const { data: loyalty } = useLoyaltySettings();
  const loyaltyOn = !!loyalty?.enabled;
  const phone = usePhone();
  const [params, setParams] = useSearchParams();

  const [slug, setSlug] = useState('');
  const [form, setForm] = useState(null);
  const [sharing, setSharing] = useState(false);

  // The part on show. A computer always shows one; a phone shows the list until a part is tapped.
  const asked = OLD_PART[params.get('part')] ?? params.get('part');
  const [part, setPart] = useState(() => (PARTS.some(p => p.key === asked) ? asked : null));
  useEffect(() => {
    if (asked === 'share') setSharing(true);
    else if (PARTS.some(p => p.key === asked)) setPart(asked);
  }, [asked]);
  const go = (key) => {
    setPart(key);
    const next = new URLSearchParams(params); next.set('part', key); setParams(next, { replace: true });
    if (phone) window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (!shop) return;
    setSlug(s => s || shop.slug || '');
    setForm(f => f ?? {
      displayName: shop.displayName ?? '',
      locationIds: shop.locationIds ?? [],
      hideOutOfStock: !!shop.hideOutOfStock,
      // On for a shop that has never been asked (the column's own default), so Save never quietly switches it off.
      showFewLeft: shop.showFewLeft !== false,
      acceptsOrders: !!shop.acceptsOrders,
      payOnDelivery: shop.payOnDelivery !== false,
      payOnline: !!shop.payOnline,
      payByUpi: !!shop.payByUpi,
      deliveryFee: shop.deliveryFee ?? 0,
      freeDeliveryAbove: shop.freeDeliveryAbove ?? '',
      minOrderValue: shop.minOrderValue ?? '',
      deliverPincodes: (shop.deliverPincodes ?? []).join(', '),
      tryOn: !!shop.tryOn,
      showAllPhotos: shop.showAllPhotos !== false,
      accounts: shop.accounts !== false,
      wishlist: shop.wishlist !== false,
      reviews: shop.reviews !== false,
      showBalances: shop.showBalances !== false,
      returnPolicy: shop.returnPolicy ?? '',
      grievanceName: shop.grievanceName ?? '',
      grievancePhone: shop.grievancePhone ?? '',
      grievanceEmail: shop.grievanceEmail ?? ''
    });
  }, [shop]);

  /*
   * Changes not saved yet (17 Dec 2026): every switch waits for the one Save, and leaving lost them without a word. While
   * anything differs from what was saved, the bar shows at the bottom, closing the tab asks first, and changing the store
   * at the top asks first.
   */
  const [savedSnap, setSavedSnap] = useState(null);
  useEffect(() => { if (form && savedSnap === null) setSavedSnap(JSON.stringify(form)); }, [form, savedSnap]);
  const dirty = !!form && savedSnap !== null && JSON.stringify(form) !== savedSnap;
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useUnsavedWork(dirty, 'changes to your online shop that are not saved yet');

  // The bar lines up with this page (not over the side menu); measured, so a collapsed menu is followed.
  const rootRef = useRef(null);
  const [span, setSpan] = useState(null);
  useLayoutEffect(() => {
    if (!dirty || phone) return undefined;
    const measure = () => {
      const el = rootRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setSpan({ left: Math.round(r.left), width: Math.round(r.width) });
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && rootRef.current) ro.observe(rootRef.current);
    window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, [dirty, phone]);

  if (isLoading || !shop || !form) {
    return <div className="card" style={{ padding: '20px 22px', color: 'var(--text-muted)' }}><Loader2 size={16} className="animate-spin" /> Loading…</div>;
  }

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const sellable = locations.filter(l => l.active);
  const toggleLocation = (id) =>
    set('locationIds', form.locationIds.includes(id) ? form.locationIds.filter(x => x !== id) : [...form.locationIds, id]);

  // The part of the address before the shop's own name, from the address the server gave (test setups differ).
  const addressPrefix = shop.url
    ? shop.url.replace(/^https?:\/\//, '').replace(new RegExp(`${shop.slug}$`), '')
    : 'shop.scaleezy.com/';
  const shareHref = shop.url
    ? `https://wa.me/?text=${encodeURIComponent(`${shop.displayName || 'Our shop'} is online. Have a look: ${shop.url}`)}`
    : null;

  /** Printing just the code in a new window: a card for the till, not this settings page. */
  const printQr = () => {
    const svg = document.getElementById('shop-qr')?.innerHTML;
    if (!svg) return;
    const w = window.open('', '_blank', 'width=480,height=620');
    if (!w) { toast.error('Your browser stopped the print window. Allow pop-ups for this page.'); return; }
    w.document.write(
      `<title>${shop.displayName || 'Our shop'}</title>` +
      '<style>body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;padding:36px 24px}' +
      'h1{font-size:20px;margin:0 0 4px}p{color:#555;margin:0 0 20px;font-size:13px}' +
      '.u{font-family:ui-monospace,monospace;font-size:13px;margin-top:16px;word-break:break-all}</style>' +
      `<h1>${shop.displayName || 'Our shop'}</h1><p>Point your phone here to see what we have</p>` +
      `${svg}<div class="u">${shop.url}</div>`
    );
    w.document.close();
    w.focus();
    w.print();
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(shop.url); toast.success('Address copied.'); }
    catch { toast.error('Could not copy it. Select the address and copy it by hand.'); }
  };
  const doSave = () => {
    const snap = JSON.stringify(form);
    save.mutate({
      ...form,
      // Typed as "500029, 500034" and saved as a list; the server keeps only real PIN codes.
      deliverPincodes: String(form.deliverPincodes ?? '').split(/[^0-9]+/).filter(Boolean)
    }, { onSuccess: () => { setSavedSnap(snap); toast.success('Saved.'); } });
  };
  const discard = () => { if (savedSnap) setForm(JSON.parse(savedSnap)); };

  /* ── What each part says on the phone list, and which still needs something ── */
  const pins = String(form.deliverPincodes ?? '').split(/[^0-9]+/).filter(Boolean);
  const ways = [form.payByUpi && 'UPI', form.payOnDelivery && 'cash on delivery', form.payOnline && 'pay now'].filter(Boolean);
  const storesOn = sellable.filter(l => form.locationIds.includes(l.id)).map(l => l.name);
  const summary = {
    address: shop.slug ? `${addressPrefix}${shop.slug}` : 'Not chosen yet',
    look: [form.displayName || 'Shop name from General Info', storesOn.length ? storesOn.join(', ') : 'no store sells online', form.tryOn ? 'try-on on' : null].filter(Boolean).join(' · '),
    orders: form.acceptsOrders ? (ways.length ? `Taking orders · ${ways.join(', ')}` : 'Taking orders · no way to pay') : 'Look and ask on WhatsApp only',
    delivery: !form.acceptsOrders ? 'Only when taking orders' : [pins.length ? `${pins.length} PIN code${pins.length === 1 ? '' : 's'}` : 'Everywhere', Number(form.deliveryFee) ? `₹${form.deliveryFee}` : 'free', form.freeDeliveryAbove ? `free above ₹${form.freeDeliveryAbove}` : null].filter(Boolean).join(' · '),
    accounts: form.accounts ? ['WhatsApp sign-in', form.wishlist && 'wishlist', form.reviews && 'reviews'].filter(Boolean).join(', ') : 'Off',
    banners: shop.slug ? 'Pictures on your shop' : 'Choose an address first',
    details: form.grievanceName && form.grievancePhone ? `${form.grievanceName} · ${form.grievancePhone}` : 'Contact needed'
  };
  const needs = {
    address: !shop.slug,
    look: storesOn.length === 0,
    orders: form.acceptsOrders && !ways.length,
    details: !(form.grievanceName && form.grievancePhone)
  };
  const current = part ?? (phone ? null : (shop.slug ? 'look' : 'address'));

  /* ── The parts ─────────────────────────────────────────────────────────────── */
  const parts = {
    address: (
      <>
        <p style={{ ...hint, margin: '0 0 14px' }}>
          {shop.isLive
            ? 'Your shop is open at this address. It cannot be changed while the shop is open, because customers may have saved it or scanned it from a poster.'
            : 'Customers open this to see your shop. Choose it carefully: once your shop has been open on an address, it is yours for good and cannot be swapped.'}
        </p>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="osx-addr">
            <span>{addressPrefix}</span>
            <input value={slug} disabled={shop.isLive} onChange={(e) => setSlug(e.target.value)} placeholder="lakshmi-silks" aria-label="Your shop's web address" />
          </div>
          {!shop.isLive && (
            /* The server tidies "Lakshmi Silks" into "lakshmi-silks"; the box shows what was actually saved. */
            <button className="btn-primary" disabled={!slug.trim() || chooseAddress.isPending}
              onClick={() => chooseAddress.mutate(slug, { onSuccess: (r) => setSlug(r.slug) })}>
              {shop.slug ? 'Change it' : 'Claim it'}
            </button>
          )}
        </div>
        {shop.url ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '12px', flexWrap: 'wrap' }}>
            <a href={shop.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '5px', minHeight: '36px' }}>
              {shop.url} <ExternalLink size={13} />
            </a>
            <button className="btn-secondary" onClick={copy} style={{ padding: '4px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <Copy size={12} /> Copy
            </button>
          </div>
        ) : shop.slug ? (
          <p style={{ ...hint, marginTop: '12px' }}>Shops are not switched on for ScaleEzy yet, so there is no address to open. Your name is saved.</p>
        ) : null}
      </>
    ),

    look: (
      <>
        <div className="osx-fields">
          <div>
            <label style={label} htmlFor="os-name">Shop name</label>
            <input id="os-name" className="input-field" value={form.displayName} maxLength={60}
              onChange={(e) => set('displayName', e.target.value)} placeholder="Empty: your name from General Info" style={{ width: '100%' }} />
          </div>
        </div>
        <div className="osx-rows">
          <Row title="Stores that sell online" desc="Only the stock in these is offered. Nothing sells online until you choose one."
            control={null}>
            <div role="group" aria-label="Stores that sell online" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {sellable.map(l => {
                const on = form.locationIds.includes(l.id);
                return (
                  <button key={l.id} type="button" role="checkbox" aria-checked={on} className={`osx-chip${on ? ' on' : ''}`} onClick={() => toggleLocation(l.id)}>
                    {on ? <Check size={13} /> : null}{l.name} <span style={{ opacity: 0.6 }}>({l.code})</span>
                  </button>
                );
              })}
              {sellable.length === 0 && <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Add a store in Settings → Stock locations first.</span>}
            </div>
          </Row>
          {/* Try-on, the one a customer gets by scanning a tag in the shop. Each spends from the shop's allowance. */}
          <Row title="Try it on" off={!shop.tryOnAvailable}
            desc={shop.tryOnAvailable
              ? 'A "See it on you" button on every piece with a photo. The customer’s photo is deleted straight after.'
              : 'Try-on is not switched on for this deployment yet.'}
            control={<Switch on={form.tryOn} disabled={!shop.tryOnAvailable} onChange={(v) => set('tryOn', v)} label="Let customers see it on themselves" />}>
            {(form.tryOn && shop.tryOnAvailable) || (form.tryOn && whatsappReady && !whatsappLinked) ? (
              <>
                <TickWarning show={!!form.tryOn && !!shop.tryOnAvailable} style={{ margin: 0 }}>Every try-on a customer makes is taken from your shop's try-on allowance.</TickWarning>
                {form.tryOn && whatsappReady && !whatsappLinked && (
                  <p style={hint}><Link to="/settings?section=WHATSAPP">Connect WhatsApp</Link> to know who tried what. Until then, try-ons work without a number.</p>
                )}
              </>
            ) : null}
          </Row>
          <Row title="Hide sold-out pieces" desc="Off: they still show, greyed, so customers see the range and can ask."
            control={<Switch on={form.hideOutOfStock} onChange={(v) => set('hideOutOfStock', v)} label="Hide pieces that are sold out" />}>
            {form.hideOutOfStock ? <TickWarning show style={{ margin: 0 }}>Sold-out pieces disappear from your shop until you add stock again.</TickWarning> : null}
          </Row>
          {/* How few are left is the shop's call; the words say exactly what a customer sees. */}
          <Row title="Say when a piece is nearly gone" desc="“Only 3 left” once five or fewer remain, nothing above that, so your stock numbers stay yours."
            control={<Switch on={form.showFewLeft} onChange={(v) => set('showFewLeft', v)} label="Say when a piece is nearly gone" />} />
        </div>
        <div style={{ marginTop: '18px' }}><ShopIcon shop={shop} /></div>
      </>
    ),

    orders: (
      <div className="osx-rows">
        <Row title="Take orders in the shop"
          desc="Customers put pieces in a bag and order; the order lands in Orders with the stock held. Your prices and offers apply, the same as the till."
          control={<Switch on={form.acceptsOrders} onChange={(v) => set('acceptsOrders', v)} label="Let customers order from my shop" />}>
          {!form.acceptsOrders ? <TickWarning show style={{ margin: 0 }}>Customers can only look and ask on WhatsApp; they can't order or pay in the shop.</TickWarning> : null}
        </Row>
        {form.acceptsOrders && (
          <>
            {/* The three ways, shown at the checkout in this order. UPI and Pay now switch ON only once their setup can
                take money (Settings → Payments); OFF is always allowed. At least one must stay on. */}
            {[
              { key: 'payByUpi', title: 'Pay by UPI', note: upiReady ? (upiWay === 'RAZORPAY' ? 'A QR or their UPI app, through your Razorpay. Confirms itself.' : 'A QR or their UPI app, straight to your UPI ID. No fee; you confirm each payment.') : <>Set up UPI in {toPayments} first.</>, ready: upiReady },
              { key: 'payOnDelivery', title: 'Cash on delivery', note: 'Cash or UPI when the order arrives.', ready: true },
              { key: 'payOnline', title: 'Pay now', note: payReady ? (form.payByUpi ? 'Card or net banking, through your Razorpay.' : 'UPI, card or net banking, through your Razorpay.') : <>Connect your Razorpay account in {toPayments} first.</>, ready: payReady }
            ].map(w => {
              const on = !!form[w.key];
              const can = w.ready || on;
              return <Row key={w.key} sub off={!can} title={w.title} desc={w.note}
                control={<Switch on={on} disabled={!can} onChange={(v) => set(w.key, v)} label={w.title} />} />;
            })}
            {(!form.payByUpi && !form.payOnDelivery && !form.payOnline) || (form.payOnline && !payReady) || (form.payOnline && payReady && payments?.mode === 'TEST') ? (
              <div className="osx-row sub" style={{ display: 'block' }}>
                {!form.payByUpi && !form.payOnDelivery && !form.payOnline && (
                  <p role="alert" style={{ ...hint, margin: 0, color: 'var(--accent-danger, #b42318)' }}>Switch on at least one way to pay, or customers cannot order.</p>
                )}
                {form.payOnline && !payReady && (
                  <p style={{ ...hint, color: 'var(--accent-danger, #b42318)' }}>
                    {payments?.connected && payments?.status === 'CONNECTED' && payments?.mode === 'TEST'
                      ? <>Your Razorpay keys are TEST keys, which take no real money. Connect your Live keys in {toPayments}.</>
                      : <>Your Razorpay keys are not working. Customers are not offered Pay now until they do; they can still pay when it arrives. Check them in {toPayments}.</>}
                  </p>
                )}
                {/* Test keys that ARE being offered: an order would look paid with no money behind it. */}
                {form.payOnline && payReady && payments?.mode === 'TEST' && (
                  <p role="alert" style={{ ...hint, color: 'var(--accent-danger, #b42318)' }}>
                    Testing: these are TEST keys, so a customer can go right through the checkout and the order will say paid, but no money reaches your Razorpay account. Connect your Live keys in {toPayments} before you sell for real.
                  </p>
                )}
              </div>
            ) : null}
          </>
        )}
      </div>
    ),

    delivery: !form.acceptsOrders ? (
      <div className="osx-empty">
        Delivery is for orders. Switch on <b>Take orders in the shop</b> first.
        <div style={{ marginTop: '12px' }}><button className="btn-secondary" onClick={() => go('orders')}>Go to Orders &amp; payment</button></div>
      </div>
    ) : (
      <>
        <div>
          <label style={label} htmlFor="os-pins">PIN codes you deliver to</label>
          <input id="os-pins" className="input-field" value={form.deliverPincodes}
            onChange={(e) => set('deliverPincodes', e.target.value)} placeholder="Empty: you deliver everywhere" style={{ width: '100%' }} />
          <p style={hint}>Separated by commas, for example 500029, 500034. A customer outside your list is told at the checkout, before typing an address, and pointed at your WhatsApp.</p>
        </div>
        <div className="osx-fields three" style={{ marginTop: '18px' }}>
          <div>
            <label style={label} htmlFor="os-fee">Delivery charge ₹</label>
            <input id="os-fee" className="input-field" inputMode="numeric" value={form.deliveryFee}
              onChange={(e) => set('deliveryFee', e.target.value.replace(/[^\d]/g, ''))} placeholder="0" style={{ width: '100%' }} />
            <p style={hint}>0 means delivery is always free.</p>
          </div>
          <div>
            <label style={label} htmlFor="os-free">Free delivery above ₹</label>
            <input id="os-free" className="input-field" inputMode="numeric" value={form.freeDeliveryAbove}
              onChange={(e) => set('freeDeliveryAbove', e.target.value.replace(/[^\d]/g, ''))} placeholder="None" style={{ width: '100%' }} />
            <p style={hint}>Customers are told how much more to add.</p>
          </div>
          <div>
            <label style={label} htmlFor="os-min">Smallest order ₹</label>
            <input id="os-min" className="input-field" inputMode="numeric" value={form.minOrderValue}
              onChange={(e) => set('minOrderValue', e.target.value.replace(/[^\d]/g, ''))} placeholder="None" style={{ width: '100%' }} />
            <p style={hint}>Counted on the pieces, not the delivery.</p>
          </div>
        </div>
      </>
    ),

    /* "Sign in with WhatsApp" (29 Oct): no password, a code from the shop's own number. Each switch is the server's
       rule too, not just a screen hiding a button. */
    accounts: (
      <div className="osx-rows">
        <Row title="Sign in with WhatsApp"
          desc="No password: a code on WhatsApp. Signed in for 90 days, customers see all their orders and saved addresses and skip the code at the checkout. Each code is one message from your daily allowance."
          control={<Switch on={form.accounts} onChange={(v) => set('accounts', v)} label="Let customers sign in with their WhatsApp number" />}>
          {form.accounts && whatsappReady && !whatsappLinked ? (
            <p role="alert" style={{ ...hint, margin: 0, color: 'var(--accent-danger, #b42318)' }}>
              Signing in needs your WhatsApp to send the code. <Link to="/settings?section=WHATSAPP">Connect WhatsApp</Link>; until then customers see "this shop cannot send codes just now".
            </p>
          ) : null}
        </Row>
        <Row sub off={!form.accounts} title="Wishlist" desc="A heart on every piece. Pieces they heart lately also show on their card in ScaleEzy CRM."
          control={<Switch on={form.accounts && form.wishlist} disabled={!form.accounts} onChange={(v) => set('wishlist', v)} label="Let customers save pieces to a wishlist" />} />
        <Row sub off={!form.accounts} title="Reviews" desc="Ratings, words and photos, only from customers whose order was delivered. You reply and hide them in ScaleEzy CRM."
          control={<Switch on={form.accounts && form.reviews} disabled={!form.accounts} onChange={(v) => set('reviews', v)} label="Let customers review what they bought" />}>
          {form.accounts && form.reviews ? <TickWarning show style={{ margin: 0 }}>Reviews from customers who received their order show on the product page straight away.</TickWarning> : null}
        </Row>
        <Row sub off={!form.accounts} title="Show points and store credit"
          desc={loyaltyOn
            ? 'On their account page, to use at your counter. Store credit shows only when they have some.'
            : <>Points show only while loyalty is on (<Link to="/settings?section=LOYALTY">Settings → Loyalty</Link>, now off). Store credit shows only when they have some.</>}
          control={<Switch on={form.accounts && form.showBalances} disabled={!form.accounts} onChange={(v) => set('showBalances', v)} label="Show customers their points and store credit" />}>
          {form.accounts && form.showBalances ? <TickWarning show style={{ margin: 0 }}>Signed-in customers will see their points and store credit balance in the shop.</TickWarning> : null}
        </Row>
      </div>
    ),

    // Only once there is an address: before that there is no shop for a banner to sit on.
    banners: shop.slug
      ? <div className="osx-banners"><ShopBanners /></div>
      : <div className="osx-empty">Choose your web address first; banners need a shop to sit on.<div style={{ marginTop: '12px' }}><button className="btn-secondary" onClick={() => go('address')}>Choose the address</button></div></div>,

    details: (
      <>
        <p style={{ ...hint, margin: '0 0 14px' }}>
          You are the seller, so the law asks for someone to contact on every page (Consumer Protection (E-Commerce) Rules 2020). Your name, address and GSTIN come from General Info.
        </p>
        <div className="osx-fields three">
          <div>
            <label style={label} htmlFor="os-gname">Who a customer contacts</label>
            <input id="os-gname" className="input-field" value={form.grievanceName} maxLength={80}
              onChange={(e) => set('grievanceName', e.target.value)} placeholder="Priya Reddy" style={{ width: '100%' }} />
          </div>
          <div>
            <label style={label} htmlFor="os-gphone">Their phone</label>
            <input id="os-gphone" className="input-field" type="tel" value={form.grievancePhone} maxLength={20}
              onChange={(e) => set('grievancePhone', e.target.value)} placeholder="98480 22338" style={{ width: '100%' }} />
          </div>
          <div>
            <label style={label} htmlFor="os-gemail">Their email</label>
            <input id="os-gemail" className="input-field" type="email" value={form.grievanceEmail} maxLength={120}
              onChange={(e) => set('grievanceEmail', e.target.value)} placeholder="shop@example.com" style={{ width: '100%' }} />
          </div>
        </div>
        <div style={{ marginTop: '16px' }}>
          <label style={label} htmlFor="os-returns">Your return policy, in your own words</label>
          <textarea id="os-returns" className="input-field" rows={4} value={form.returnPolicy} maxLength={4000}
            onChange={(e) => set('returnPolicy', e.target.value)}
            placeholder="Unworn pieces with the tag on can be returned within 7 days, with the bill."
            style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit' }} />
        </div>
      </>
    )
  };
  const partInfo = PARTS.find(p => p.key === current);

  /* ── The status header: the one thing that matters most, first ── */
  const missing = shop.missingBeforeLive ?? [];
  const header = (
    <div className="osx-status">
      <div style={{ minWidth: 0 }}>
        <div className="osx-status-addr">
          {shop.slug ? <>{addressPrefix}<b>{shop.slug}</b></> : 'No web address yet'}
          {!shop.isLive && <button type="button" onClick={() => go('address')}>{shop.slug ? 'change' : 'choose one'}</button>}
        </div>
        <h2>{shop.isLive ? 'Your shop is open' : 'Your shop is not open yet'}</h2>
        <div className="osx-status-todo">
          {shop.isLive
            ? <span>Customers can see it{form.acceptsOrders ? ' and order' : ' and ask on WhatsApp'}.</span>
            : missing.length
              ? missing.map(m => <span key={m} className="miss">Needs {m}</span>)
              : <span>Ready. Nothing is shown to anybody until you open it.</span>}
        </div>
      </div>
      <div className="osx-status-acts">
        {shop.url && <a className="osx-ghost" href={shop.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Preview</a>}
        {shop.isLive && shop.url && <button type="button" className="osx-ghost" onClick={() => setSharing(true)}><Share2 size={14} /> Share</button>}
        {shop.isLive
          ? <button type="button" className="osx-ghost" disabled={setOpen.isPending} onClick={() => setOpen.mutate(false)}>Close the shop</button>
          : <button type="button" className="osx-open" disabled={setOpen.isPending || missing.length > 0 || dirty}
              title={dirty ? 'Save your changes first' : undefined} onClick={() => setOpen.mutate(true)}>Open my shop</button>}
      </div>
    </div>
  );

  const nav = (
    <nav className="osx-nav" aria-label="Online shop settings">
      {PARTS.map(p => (
        <button key={p.key} type="button" className={`osx-nav-i${current === p.key ? ' on' : ''}`} aria-current={current === p.key ? 'page' : undefined} onClick={() => go(p.key)}>
          <p.icon size={16} aria-hidden="true" />
          <span className="osx-nav-txt">
            <span className="osx-nav-t">{p.title}</span>
            {phone && <span className={`osx-nav-s${needs[p.key] ? ' warn' : ''}`}>{summary[p.key]}</span>}
          </span>
          {needs[p.key] && !phone ? <span className="osx-dot" title="Needs something" /> : null}
          {phone ? <ChevronRight size={18} className="osx-chev" aria-hidden="true" /> : null}
        </button>
      ))}
    </nav>
  );

  return (
    <div ref={rootRef} className={`osx${phone ? ' phone' : ''}`} style={dirty ? { paddingBottom: phone ? 76 : 68 } : undefined}>
      <div className="osx-top">
        <h2>Online shop</h2>
        <PageHelp id="settings-online-shop" />
      </div>
      {/* On a phone a part, once opened, has the screen to itself. */}
      {!(phone && current) && header}

      {phone && !current ? nav : (
        <div className="osx-body">
          {!phone && nav}
          <section className="osx-pane" aria-labelledby="osx-pane-title">
            {phone && (
              <button type="button" className="osx-back" onClick={() => setPart(null)}><ChevronLeft size={18} /> Online shop</button>
            )}
            <h2 id="osx-pane-title">{partInfo?.title}</h2>
            {parts[current]}
          </section>
        </div>
      )}

      {/* Save when nothing is waiting is pointless; while something is, the bar carries Discard and Save. */}
      {dirty && createPortal(
        <div className="os-savebar" role="region" aria-label="Unsaved changes" style={{
          position: 'fixed', bottom: 0, zIndex: 60, boxSizing: 'border-box',
          ...(phone || !span ? { left: 0, right: 0 } : { left: span.left, width: span.width }),
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
          padding: phone ? '12px 16px calc(12px + env(safe-area-inset-bottom, 0px))' : '12px 0',
          background: 'var(--bg-card)', borderTop: '1px solid var(--border-light)'
        }}>
          <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', paddingLeft: phone ? 0 : 4, minWidth: 0 }}>
            Unsaved changes
            {!shop.slug && <span style={{ display: 'block', fontSize: '12px', fontWeight: 400, color: 'var(--text-secondary)' }}>Choose your web address first, then save.</span>}
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="btn-secondary" onClick={discard} disabled={save.isPending}>Discard</button>
            <button type="button" id="os-save" className="btn-primary" disabled={!shop.slug || save.isPending} onClick={doSave}
              title={!shop.slug ? 'Choose your web address first' : undefined}>
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>,
        document.body
      )}

      <CreditDialog open={sharing} onClose={() => setSharing(false)} title="Share your shop" width={460}
        sub="Send the link on WhatsApp, or print the code and put it by the till. A customer points their phone at it and your shop opens.">
        {shop.url && (
          <div style={{ display: 'flex', gap: '20px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div id="shop-qr" style={{ padding: '12px', background: '#fff', borderRadius: '10px', border: '1px solid var(--border-light)' }}>
              <QRCodeSVG value={shop.url} size={140} level="M" marginSize={0} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'stretch', flex: '1 1 160px' }}>
              <a className="btn-primary" href={shareHref} target="_blank" rel="noopener noreferrer"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px', textDecoration: 'none' }}>
                <Share2 size={15} /> Share on WhatsApp
              </a>
              <button className="btn-secondary" onClick={copy} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}><Copy size={15} /> Copy the link</button>
              <button className="btn-secondary" onClick={printQr} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}><Printer size={15} /> Print the code</button>
            </div>
          </div>
        )}
      </CreditDialog>
    </div>
  );
}
