import React, { useEffect, useState } from 'react';
import { Globe, Check, Loader2, AlertTriangle, ExternalLink, Copy, Share2, Printer, ShoppingBag, UserRound } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { useOnlineShop, useChooseShopAddress, useSaveOnlineShop, useSetShopOpen, useShopPayments } from '../../hooks/useOnlineShop';
import { Link } from 'react-router-dom';
import ShopBanners from './ShopBanners';
import ShopIcon from './ShopIcon';
import TickWarning from '../common/TickWarning';
import PageHelp from '../common/PageHelp';
import { useLocationContext } from '../../contexts/LocationContext';
import { useUnsavedWork } from '../../contexts/UnsavedWorkContext';
import usePhone from '../../hooks/usePhone';
import { useWhatsAppOverview } from '../../hooks/useWhatsApp';
import { useLoyaltySettings } from '../../hooks/useLoyalty';

/**
 * Settings -> Online shop: the owner claims an address, says which stores sell online, and opens
 * the shop.
 *
 * The address is the part to be careful with, and the screen says so. Once the shop has been open
 * on an address it is kept for good -- customers may have scanned it off a poster or saved it from
 * a WhatsApp message that cannot be edited -- so the box stops being editable after the first
 * opening rather than failing later with a refusal the owner cannot act on.
 */

const card = { padding: '20px 22px', marginBottom: '16px' };
const h3 = { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 600, margin: '0 0 4px', color: 'var(--text-primary)' };
const hint = { fontSize: '12px', color: 'var(--text-secondary)', margin: '0 0 14px' };
const label = { display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' };

export default function OnlineShopSettings() {
  const { data: shop, isLoading } = useOnlineShop();
  // Whether the shop's WhatsApp is linked: it sends the code customers prove their number with before a try-on.
  const { data: whatsapp, isSuccess: whatsappReady } = useWhatsAppOverview();
  const whatsappLinked = whatsapp?.account?.status === 'CONNECTED';
  const { locations } = useLocationContext();
  const chooseAddress = useChooseShopAddress();
  const save = useSaveOnlineShop();
  // Whether the shop's Razorpay account can take real money right now -- the server's answer, not
  // a guess from what the keys look like. It decides whether "Online" can be switched on.
  const { data: payments } = useShopPayments();
  const payReady = !!payments?.readyForCustomers;
  // Pay by UPI can be ticked once Settings → Payments has it set up (a UPI ID, or working Razorpay keys).
  const upiReady = !!shop?.upiReady;
  const upiWay = shop?.upiWay ?? 'DIRECT';
  const toPayments = <Link to="/settings?section=PAYMENTS">Settings → Razorpay account</Link>;
  const setOpen = useSetShopOpen();
  const { data: loyalty } = useLoyaltySettings();
  const loyaltyOn = !!loyalty?.enabled;

  const [slug, setSlug] = useState('');
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (!shop) return;
    setSlug(s => s || shop.slug || '');
    setForm(f => f ?? {
      displayName: shop.displayName ?? '',
      locationIds: shop.locationIds ?? [],
      hideOutOfStock: !!shop.hideOutOfStock,
      // Defaults to on for a shop that has never been asked, matching the column's own default --
      // otherwise opening Settings and pressing Save would quietly switch it off.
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
      // On unless the shop said no (the columns' own default), so Save never switches them off.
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
   * Changes not saved yet (17 Dec 2026, the whole-app walk). Every tick on this long page waits for the one Save at the
   * bottom, and leaving lost them without a word -- "Let customers order" ticked, the page left, the shop still not
   * taking orders. While anything differs from what was saved, the Save row stays on screen at the bottom, closing the
   * tab asks first, and changing the store at the top asks first.
   */
  const [savedSnap, setSavedSnap] = useState(null);
  const phone = usePhone();
  useEffect(() => { if (form && savedSnap === null) setSavedSnap(JSON.stringify(form)); }, [form, savedSnap]);
  const dirty = !!form && savedSnap !== null && JSON.stringify(form) !== savedSnap;
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useUnsavedWork(dirty, 'changes to your online shop that are not saved yet');

  if (isLoading || !shop || !form) {
    return <div className="card" style={{ ...card, color: 'var(--text-muted)' }}><Loader2 size={16} className="animate-spin" /> Loading…</div>;
  }

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const sellable = locations.filter(l => l.active);
  const toggleLocation = (id) =>
    set('locationIds', form.locationIds.includes(id) ? form.locationIds.filter(x => x !== id) : [...form.locationIds, id]);

  /**
   * The part of the address before the shop's own name.
   *
   * Taken from the address the server gave rather than written in here: on a test setup shops live
   * somewhere else entirely, and a box that says shop.scaleezy.com while the link underneath says
   * something different is a screen telling the owner something untrue.
   */
  const addressPrefix = shop.url
    ? shop.url.replace(/^https?:\/\//, '').replace(new RegExp(`${shop.slug}$`), '')
    : 'shop.scaleezy.com/';

  /**
   * A message an owner would actually send: their shop's name and the link, nothing salesy. They
   * can edit it in WhatsApp before sending, which is why it is short.
   */
  const shareHref = shop.url
    ? `https://wa.me/?text=${encodeURIComponent(`${shop.displayName || 'Our shop'} is online. Have a look: ${shop.url}`)}`
    : null;

  /**
   * Printing just the code, not the whole settings page. A new window rather than a print
   * stylesheet on this screen: the owner wants a card to stick by the till, and everything else
   * on this page -- their grievance email, their return policy -- has no business on it.
   */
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

  return (
    <div>
      {/* ── The address ─────────────────────────────────────────────────────────────── */}
      <div className="card" style={card}>
        <div className="page-title-row">
          <h3 style={h3}><Globe size={16} /> Your shop's web address</h3>
          <PageHelp id="settings-online-shop" />
        </div>
        <p style={hint}>
          {shop.isLive
            ? 'Your shop is open at this address. It cannot be changed while the shop is open, because customers may have saved it or scanned it from a poster.'
            : 'Customers will open this to see your shop. Choose it carefully: once your shop has been open on an address, it is yours for good and cannot be swapped.'}
        </p>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flex: '1 1 320px', minWidth: 0 }}>
            <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>{addressPrefix}</span>
            <input className="input-field" value={slug} disabled={shop.isLive}
              onChange={(e) => setSlug(e.target.value)} placeholder="lakshmi-silks" aria-label="Your shop's web address"
              style={{ flex: 1, minWidth: 0, fontFamily: 'var(--font-mono)' }} />
          </div>
          {!shop.isLive && (
            /* The server tidies "Lakshmi Silks" into "lakshmi-silks"; echo back what was
               actually saved, or the box keeps showing what is not the shop's address. */
            <button className="btn-secondary" disabled={!slug.trim() || chooseAddress.isPending}
              onClick={() => chooseAddress.mutate(slug, { onSuccess: (r) => setSlug(r.slug) })}>
              {shop.slug ? 'Change it' : 'Claim it'}
            </button>
          )}
        </div>

        {shop.url ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '12px', flexWrap: 'wrap' }}>
            <a href={shop.url} target="_blank" rel="noopener noreferrer"
              style={{ fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '5px', minHeight: '36px' }}>
              {shop.url} <ExternalLink size={13} />
            </a>
            <button className="btn-secondary" onClick={copy} style={{ padding: '4px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <Copy size={12} /> Copy
            </button>
          </div>
        ) : shop.slug ? (
          <p style={{ ...hint, marginTop: '12px', marginBottom: 0 }}>
            Shops are not switched on for ScaleEzy yet, so there is no address to open. Your name is saved.
          </p>
        ) : null}
      </div>

      {/* ── What the shop shows ─────────────────────────────────────────────────────── */}
      <div className="card" style={card}>
        <h3 style={h3}>What customers see</h3>
        <p style={hint}>Leave the name empty to use your shop's name from General Info.</p>

        <div style={{ display: 'grid', gap: '14px', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
          <div>
            <label style={label} htmlFor="os-name">Shop name</label>
            <input id="os-name" className="input-field" value={form.displayName} maxLength={60}
              onChange={(e) => set('displayName', e.target.value)} placeholder="Lakshmi Silks" style={{ width: '100%' }} />
          </div>
        </div>

        <div style={{ marginTop: '16px' }}>
          <span style={label}>Which stores sell online</span>
          <p style={{ ...hint, marginBottom: '8px' }}>
            Only the stock in these is offered. Nothing is sold online until you tick at least one.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {sellable.map(l => (
              <label key={l.id} style={{
                display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '7px 12px', cursor: 'pointer',
                border: '1px solid var(--border-light)', borderRadius: '8px',
                background: form.locationIds.includes(l.id) ? 'var(--bg-hover)' : 'transparent'
              }}>
                <input type="checkbox" checked={form.locationIds.includes(l.id)} onChange={() => toggleLocation(l.id)} />
                <span style={{ fontSize: '13px' }}>{l.name} <span style={{ color: 'var(--text-muted)' }}>({l.code})</span></span>
              </label>
            ))}
            {sellable.length === 0 && <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Add a store in Settings → Stock locations first.</span>}
          </div>
        </div>

        {/* One switch for the whole catalogue. Nobody is going to set this on four hundred
            products one at a time, which is what made it worth a shop-level setting. */}
        <ShopIcon shop={shop} />

        {/*
          "Show every photo of a product" stood here and has been taken away.

          It decided whether customers saw RAW_UPLOAD pictures -- and RAW_UPLOAD had meanwhile
          become the way a merchant says "not in my shop". The Images tab's hide button sets it,
          the gallery labels those pictures NOT IN YOUR SHOP, and the flat-lay upload promises
          the flat-lay stays out of the shop. With this switched on, all three were untrue: one
          shop had twenty-two pictures it had hidden, every one of them live, and pressing hide
          again did nothing because this outranked it.

          A decision about one picture beats a default about all of them. So the picture wins,
          and a switch that can only contradict it is not worth keeping. The column stays in the
          database for now; nothing reads it.
        */}

        {/* Try-on, the same one a customer gets by scanning a tag in the shop -- on the page, for
            somebody at home. Every try-on spends a generation from this shop's own allowance, so
            it is the shop's decision, and it cannot be switched on where the platform has no
            try-on at all. */}
        <label style={{
          display: 'flex', gap: '9px', alignItems: 'flex-start', marginTop: '16px',
          cursor: shop.tryOnAvailable ? 'pointer' : 'not-allowed', opacity: shop.tryOnAvailable ? 1 : 0.55
        }}>
          <input type="checkbox" checked={form.tryOn} disabled={!shop.tryOnAvailable}
            onChange={(e) => set('tryOn', e.target.checked)}
            style={{ width: '16px', height: '16px', marginTop: '2px' }} />
          <span style={{ fontSize: '13px' }}>
            Let customers see it on themselves
            <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>
              {shop.tryOnAvailable
                ? 'A "See it on you" button on every piece with a photo. Each one uses a try-on from your allowance, and the customer’s photograph is deleted straight after.'
                : 'Try-on is not switched on for this deployment yet.'}
            </span>
          </span>
        </label>
        <TickWarning show={!!form.tryOn && !!shop.tryOnAvailable} style={{ margin: '8px 0 0 25px' }}>Every try-on a customer makes is taken from your shop's try-on allowance.</TickWarning>
        {/* Customers prove their WhatsApp number before a try-on, so you know who tried what -- only
            when your WhatsApp is connected (it sends the code). Without it try-ons still work, anonymous. */}
        {form.tryOn && whatsappReady && !whatsappLinked && (
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '6px 0 0 25px' }}>
            <Link to="/settings?section=WHATSAPP">Connect WhatsApp</Link> to know who tried what. Until then, try-ons work without a number.
          </p>
        )}

        <label style={{ display: 'flex', gap: '9px', alignItems: 'flex-start', marginTop: '16px', cursor: 'pointer' }}>
          <input type="checkbox" checked={form.hideOutOfStock} onChange={(e) => set('hideOutOfStock', e.target.checked)}
            style={{ width: '16px', height: '16px', marginTop: '2px' }} />
          <span style={{ fontSize: '13px' }}>
            Hide pieces that are sold out
            <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>
              Off: they still show, greyed, so customers see the range and can ask.
            </span>
          </span>
        </label>
        <TickWarning show={!!form.hideOutOfStock} style={{ margin: '8px 0 0 25px' }}>Sold-out pieces disappear from your shop until you add stock again.</TickWarning>

        {/*
          Saying how few are left is the shop's call, not ours -- which is why it is a switch
          rather than something we simply started printing on everybody's pages. The wording says
          what a customer will actually see and where the line is, so nobody has to turn it on and
          go and look to find out how much of their stock it gives away.
        */}
        <label style={{ display: 'flex', gap: '9px', alignItems: 'flex-start', marginTop: '16px', cursor: 'pointer' }}>
          <input type="checkbox" checked={form.showFewLeft} onChange={(e) => set('showFewLeft', e.target.checked)}
            style={{ width: '16px', height: '16px', marginTop: '2px' }} />
          <span style={{ fontSize: '13px' }}>
            Say when a piece is nearly gone
            <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>
              Customers see &ldquo;Only 3 left&rdquo; once five or fewer remain, and nothing at all above
              that &mdash; so your stock numbers stay yours.
            </span>
          </span>
        </label>
      </div>

      {/* ── Taking orders ───────────────────────────────────────────────────────────
          Off until the shop says otherwise. Turning it on holds real stock and promises a real
          delivery, so it is a decision rather than a default. */}
      <div id="os-orders" className="card" style={{ ...card, scrollMarginTop: 12 }}>
        <h3 style={h3}><ShoppingBag size={16} /> Taking orders</h3>
        <p style={hint}>
          With this off, customers can look at your shop and ask you on WhatsApp — which is how
          many shops prefer to sell. With it on, they can put pieces in a bag and order them
          outright, and the order lands in Orders with the stock already held for it.
        </p>

        <label style={{ display: 'flex', gap: '9px', alignItems: 'flex-start', cursor: 'pointer' }}>
          <input type="checkbox" checked={form.acceptsOrders} onChange={(e) => set('acceptsOrders', e.target.checked)}
            style={{ width: '16px', height: '16px', marginTop: '2px' }} />
          <span style={{ fontSize: '13px' }}>
            Let customers order from my shop
            <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>
              Your prices and your offers apply automatically — the same ones your till uses.
            </span>
          </span>
        </label>
        <TickWarning show={!form.acceptsOrders} style={{ margin: '8px 0 0 25px' }}>Customers can only look and ask on WhatsApp; they can't order or pay in the shop.</TickWarning>

        {form.acceptsOrders && (
          <div style={{ marginTop: '18px', paddingTop: '16px', borderTop: '1px solid var(--border-light)' }}>
            <span style={label}>How customers may pay</span>
            {/*
              The three ways, each the shop's choice, shown at the checkout in this order (26 Nov 2026). Pay by UPI and
              Pay now can be switched ON only once their setup can take money (Settings → Payments: a UPI ID, or working
              Razorpay keys); OFF is always allowed. At least one must stay on while orders are taken.
            */}
            <div role="group" aria-label="How customers may pay" style={{ display: 'grid', gap: '8px', marginTop: '6px' }}>
              {[
                { key: 'payByUpi', title: 'Pay by UPI', note: upiReady ? (upiWay === 'RAZORPAY' ? 'A QR or their UPI app, through your Razorpay. Confirms itself.' : 'A QR or their UPI app, straight to your UPI ID. No fee; you confirm each payment.') : 'Set up UPI in Settings → Payments first.', ready: upiReady },
                { key: 'payOnDelivery', title: 'Cash on delivery', note: 'Cash or UPI when the order arrives.', ready: true },
                { key: 'payOnline', title: 'Pay now', note: payReady ? (form.payByUpi ? 'Card or net banking, through your Razorpay.' : 'UPI, card or net banking, through your Razorpay.') : 'Connect your Razorpay account in Settings → Payments first.', ready: payReady }
              ].map(w => {
                const on = !!form[w.key];
                const can = w.ready || on;
                return (
                  <div key={w.key} role="checkbox" aria-checked={on} aria-disabled={!can || undefined} tabIndex={can ? 0 : -1}
                    onClick={() => can && set(w.key, !on)}
                    onKeyDown={(e) => { if (can && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); set(w.key, !on); } }}
                    style={{
                      display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '9px 12px', borderRadius: '8px',
                      border: `1px solid ${on ? 'var(--accent-primary, #164B1E)' : 'var(--border-light)'}`,
                      background: on ? 'var(--bg-hover)' : 'transparent', cursor: can ? 'pointer' : 'not-allowed', opacity: can ? 1 : 0.55
                    }}>
                    <span aria-hidden="true" style={{ width: '16px', height: '16px', borderRadius: '4px', flex: 'none', marginTop: '1px', border: '1.5px solid var(--accent-primary, #164B1E)', background: on ? 'var(--accent-primary, #164B1E)' : 'transparent', display: 'grid', placeItems: 'center', color: '#fff' }}>
                      {on && <Check size={11} />}
                    </span>
                    <span style={{ fontSize: '13px' }}>
                      <b style={{ fontWeight: 600 }}>{w.title}</b>
                      <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>{w.note}</span>
                    </span>
                  </div>
                );
              })}
            </div>
            {!form.payByUpi && !form.payOnDelivery && !form.payOnline && (
              <span role="alert" style={{ ...hint, marginBottom: 0, marginTop: '6px', display: 'block', color: 'var(--accent-danger, #b42318)' }}>
                Tick at least one way to pay, or customers cannot order.
              </span>
            )}
            {!payReady && (
              <span style={{ ...hint, marginBottom: 0, marginTop: '6px', display: 'block' }}>
                {payments?.connected && payments?.status === 'CONNECTED' && payments?.mode === 'TEST'
                  ? <>Your Razorpay keys are TEST keys, which take no real money. Connect your Live keys in {toPayments} to offer paying online.</>
                  : payments?.connected
                    ? <>Your Razorpay keys are not working. Check them in {toPayments} to offer paying online.</>
                    : <>To take payment online, connect your Razorpay account in {toPayments}.</>}
              </span>
            )}
            {form.payOnline && !payReady && (
              <span style={{ ...hint, marginBottom: 0, marginTop: '4px', display: 'block', color: 'var(--accent-danger, #b42318)' }}>
                Customers are not being offered it until the keys work again — they can still pay when it arrives.
              </span>
            )}
            {/*
              Test keys that ARE being offered. The warning above cannot say this, because it only
              shows when the option is refused — so a shop testing its checkout would see nothing at
              all, and an order would look paid with no money behind it.
            */}
            {form.payOnline && payReady && payments?.mode === 'TEST' && (
              <span role="alert" style={{ ...hint, marginBottom: 0, marginTop: '4px', display: 'block', color: 'var(--accent-danger, #b42318)' }}>
                Testing: these are TEST keys, so a customer can go right through the checkout and the
                order will say paid — but no money reaches your Razorpay account. Connect your Live
                keys in {toPayments} before you sell for real.
              </span>
            )}

            <div style={{ marginTop: '16px' }}>
              <label style={label} htmlFor="os-pins">Where you deliver</label>
              <input id="os-pins" className="input-field" value={form.deliverPincodes}
                onChange={(e) => set('deliverPincodes', e.target.value)}
                placeholder="Leave empty to deliver everywhere" style={{ width: '100%' }} />
              <span style={{ ...hint, marginBottom: 0 }}>
                PIN codes, separated by commas — for example 500029, 500034. Leave it empty and you
                deliver everywhere. A customer outside your list is told at the checkout, before
                they have typed out an address, and pointed at your WhatsApp.
              </span>
            </div>

            <div style={{ display: 'grid', gap: '14px', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', marginTop: '16px' }}>
              <div>
                <label style={label} htmlFor="os-fee">Delivery charge</label>
                <input id="os-fee" className="input-field" type="number" min="0" step="1" value={form.deliveryFee}
                  onChange={(e) => set('deliveryFee', e.target.value)} placeholder="0" style={{ width: '100%' }} />
                <span style={{ ...hint, marginBottom: 0 }}>0 means delivery is always free.</span>
              </div>
              <div>
                <label style={label} htmlFor="os-free">Free delivery above</label>
                <input id="os-free" className="input-field" type="number" min="0" step="1" value={form.freeDeliveryAbove}
                  onChange={(e) => set('freeDeliveryAbove', e.target.value)} placeholder="Leave empty for none" style={{ width: '100%' }} />
                <span style={{ ...hint, marginBottom: 0 }}>Customers are told how much more to add.</span>
              </div>
              <div>
                <label style={label} htmlFor="os-min">Smallest order you will send</label>
                <input id="os-min" className="input-field" type="number" min="0" step="1" value={form.minOrderValue}
                  onChange={(e) => set('minOrderValue', e.target.value)} placeholder="Leave empty for none" style={{ width: '100%' }} />
                <span style={{ ...hint, marginBottom: 0 }}>Counted on the pieces, not the delivery.</span>
              </div>
            </div>
          </div>
        )}
      </div>


      {/* ── Customer accounts ─────────────────────────────────────────────────────────
          "Sign in with WhatsApp" on the shop (29 Oct): no password, a code from the shop's own number.
          Each switch is the server's rule too (routes/shop-public, online-shop/account), not just a
          screen hiding a button. */}
      <div id="os-accounts" className="card" style={{ ...card, scrollMarginTop: 12 }}>
        <h3 style={h3}><UserRound size={16} /> Customer accounts</h3>
        <p style={hint}>
          Customers sign in with their WhatsApp number and a code, with no password, and stay signed in on
          their phone for 90 days. Signed in, they see every order they placed with that number, from any
          phone, and their saved addresses, and they skip the code at the checkout. A customer who
          confirms their number while ordering is signed in automatically.
        </p>

        <label style={{ display: 'flex', gap: '9px', alignItems: 'flex-start', cursor: 'pointer' }}>
          <input type="checkbox" checked={form.accounts} onChange={(e) => set('accounts', e.target.checked)}
            aria-label="Let customers sign in with their WhatsApp number" style={{ width: '16px', height: '16px', marginTop: '2px' }} />
          <span style={{ fontSize: '13px' }}>
            Let customers sign in with their WhatsApp number
            <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>
              Each sign-in code is one message from your WhatsApp number's daily allowance. Off: no Sign in
              on your shop; customers order and follow their order from its link, as before.
            </span>
          </span>
        </label>
        {form.accounts && whatsappReady && !whatsappLinked && (
          <p role="alert" style={{ fontSize: '12px', color: 'var(--accent-danger, #b42318)', margin: '6px 0 0 25px' }}>
            Signing in needs your WhatsApp to send the code. <Link to="/settings?section=WHATSAPP">Connect WhatsApp</Link> —
            until then customers see "this shop cannot send codes just now".
          </p>
        )}

        <div style={{ marginLeft: '25px', opacity: form.accounts ? 1 : 0.5 }}>
          <label style={{ display: 'flex', gap: '9px', alignItems: 'flex-start', marginTop: '14px', cursor: form.accounts ? 'pointer' : 'not-allowed' }}>
            <input type="checkbox" checked={form.accounts && form.wishlist} disabled={!form.accounts}
              onChange={(e) => set('wishlist', e.target.checked)}
              aria-label="Let customers save pieces to a wishlist" style={{ width: '16px', height: '16px', marginTop: '2px' }} />
            <span style={{ fontSize: '13px' }}>
              Let customers save pieces to a wishlist
              <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>
                A heart on every piece, kept until they take it off. Pieces they heart lately also show on
                their card in ScaleEzy CRM.
              </span>
            </span>
          </label>
          <label style={{ display: 'flex', gap: '9px', alignItems: 'flex-start', marginTop: '14px', cursor: form.accounts ? 'pointer' : 'not-allowed' }}>
            <input type="checkbox" checked={form.accounts && form.reviews} disabled={!form.accounts}
              onChange={(e) => set('reviews', e.target.checked)}
              aria-label="Let customers review what they bought" style={{ width: '16px', height: '16px', marginTop: '2px' }} />
            <span style={{ fontSize: '13px' }}>
              Let customers review what they bought
              <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ratings, words and photos on each product page, only from customers whose order was delivered.
                You reply to them, and hide any that break the rules, in ScaleEzy CRM.
              </span>
            </span>
          </label>
          <TickWarning show={!!form.accounts && !!form.reviews} style={{ margin: '8px 0 0 25px' }}>Reviews from customers who received their order show on the product page straight away.</TickWarning>
          <label style={{ display: 'flex', gap: '9px', alignItems: 'flex-start', marginTop: '14px', cursor: form.accounts ? 'pointer' : 'not-allowed' }}>
            <input type="checkbox" checked={form.accounts && form.showBalances} disabled={!form.accounts}
              onChange={(e) => set('showBalances', e.target.checked)}
              aria-label="Show customers their points and store credit" style={{ width: '16px', height: '16px', marginTop: '2px' }} />
            <span style={{ fontSize: '13px' }}>
              Show customers their points and store credit
              <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>
                {loyaltyOn
                  ? 'On their account page, to use at your counter. Store credit shows only when they have some.'
                  : <>Points show only while loyalty is on (<Link to="/settings?section=LOYALTY">Settings → Loyalty</Link>, now off). Store credit shows only when they have some.</>}
              </span>
            </span>
          </label>
          <TickWarning show={!!form.accounts && !!form.showBalances} style={{ margin: '8px 0 0 25px' }}>Signed-in customers will see their points and store credit balance in the shop.</TickWarning>
        </div>
      </div>

      {/* ── Banners ─────────────────────────────────────────────────────────────────
          Only once there is an address. Before that there is no shop for a banner to sit on,
          and a picture uploaded to nothing is work the owner would have to do again. */}
      {shop.slug ? <div id="os-banners" style={{ scrollMarginTop: 12 }}><ShopBanners /></div> : null}

      {/* ── The shop is the seller ──────────────────────────────────────────────────── */}
      <div className="card" style={card}>
        <h3 style={h3}>Your details on the shop</h3>
        <p style={hint}>
          You are the seller, so the law asks for your details and someone to contact on every page
          (Consumer Protection (E-Commerce) Rules 2020). Your name, address and GSTIN come from
          General Info.
        </p>
        <div style={{ display: 'grid', gap: '14px', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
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
        <div style={{ marginTop: '14px' }}>
          <label style={label} htmlFor="os-returns">Your return policy, in your own words</label>
          <textarea id="os-returns" className="input-field" rows={3} value={form.returnPolicy} maxLength={4000}
            onChange={(e) => set('returnPolicy', e.target.value)}
            placeholder="Unworn pieces with the tag on can be returned within 7 days, with the bill."
            style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit' }} />
        </div>
      </div>

      <div style={{
        display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '20px',
        // On a phone the page's layout clips overflow, so a sticky row never stuck: it is fixed to the screen instead.
        ...(dirty ? { zIndex: 50, padding: '12px 16px', background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '12px', boxShadow: 'var(--shadow-dropdown)',
          ...(phone ? { position: 'fixed', left: 12, right: 12, bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', marginBottom: 0 } : { position: 'sticky', bottom: 0 }) } : {})
      }}>
        <button id="os-save" className="btn-primary" disabled={!shop.slug || save.isPending} onClick={() => {
          const snap = JSON.stringify(form);
          save.mutate({
            ...form,
            // Typed as "500029, 500034" and saved as a list; the server keeps only real PIN codes.
            deliverPincodes: String(form.deliverPincodes ?? '').split(/[^0-9]+/).filter(Boolean)
          }, { onSuccess: () => { setSavedSnap(snap); toast.success('Saved.'); } });
        }}>
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
        {dirty && <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Changes not saved yet.</span>}
      </div>

      {/* ── Sharing it ──────────────────────────────────────────────────────────────── */}
      {shop.isLive && shop.url && (
        <div id="os-share" className="card no-print" style={{ ...card, scrollMarginTop: 12 }}>
          <h3 style={h3}><Share2 size={16} /> Share your shop</h3>
          <p style={hint}>
            Send the link on WhatsApp, or print the code and put it by the till. A customer points
            their phone at it and your shop opens.
          </p>
          <div style={{ display: 'flex', gap: '22px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div id="shop-qr" style={{ padding: '12px', background: '#fff', borderRadius: '10px', border: '1px solid var(--border-light)' }}>
              <QRCodeSVG value={shop.url} size={132} level="M" marginSize={0} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start' }}>
              <a className="btn-primary" href={shareHref} target="_blank" rel="noopener noreferrer"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', textDecoration: 'none' }}>
                <Share2 size={15} /> Share on WhatsApp
              </a>
              <button className="btn-secondary" onClick={copy} style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                <Copy size={15} /> Copy the link
              </button>
              <button className="btn-secondary" onClick={printQr} style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                <Printer size={15} /> Print the code
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Opening it ──────────────────────────────────────────────────────────────── */}
      <div className="card" style={card}>
        <h3 style={h3}>
          {shop.isLive ? <><Check size={16} color="var(--accent-success, #22c55e)" /> Your shop is open</> : 'Open your shop'}
        </h3>
        {shop.isLive ? (
          <>
            <p style={hint}>Customers can see it and order from you. Closing it tells anyone who opens the link that it is shut; it does not delete anything.</p>
            <button className="btn-secondary" disabled={setOpen.isPending} onClick={() => setOpen.mutate(false)}>Close the shop</button>
          </>
        ) : shop.missingBeforeLive?.length ? (
          <p style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '13px', color: 'var(--text-secondary)', margin: 0 }}>
            <AlertTriangle size={15} color="var(--accent-gold)" style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>Before it can open, it needs {shop.missingBeforeLive.join(', and ')}.</span>
          </p>
        ) : (
          <>
            <p style={hint}>Nothing is shown to anybody until you press this.</p>
            <button className="btn-primary" disabled={setOpen.isPending} onClick={() => setOpen.mutate(true)}>Open my shop</button>
          </>
        )}
      </div>
    </div>
  );
}
