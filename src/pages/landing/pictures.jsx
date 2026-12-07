import React, { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';

/**
 * The product, rebuilt in code for the landing page (7 Dec 2026): sample saree-shop data, never a real shop's or the
 * test shop's. Drawn rather than screenshotted so it follows light and dark, stays sharp, and loads instantly.
 * Every picture is aria-hidden: the words around it say the same thing.
 */

const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** A number, shown as it is at once (owner, 7 Dec: nothing should take time to appear). */
export function CountUp({ to, money = true }) {
  return <span>{money ? inr(to) : Math.round(to).toLocaleString('en-IN')}</span>;
}

/** Adds lx-in to its child the first time it is a third on screen: the CSS starts that picture's one animation. */
export function OnSight({ children, className = '', amount = 0.35, as: Tag = 'div', ...rest }) {
  const ref = useRef(null);
  const seen = useInView(ref, { once: true, amount });
  return <Tag ref={ref} className={`${className} ${seen ? 'lx-in' : ''}`} {...rest}>{children}</Tag>;
}

const SAREES = [
  { name: 'Kanchi pattu, rani pink', colour: '#C2185B', img: '/landing/thumb-kanchi-rani-pink.webp', sold: 7, rack: 'B2', cost: 8200, price: 12500, left: '2 of 6', low: true },
  { name: 'Banarasi georgette, peacock', colour: '#0E6E7A', img: '/landing/thumb-banarasi-peacock.webp', sold: 5, rack: 'A4', cost: 5600, price: 8500, left: '9' },
  { name: 'Gadwal cotton, mustard', colour: '#D99A1E', img: '/landing/thumb-gadwal-mustard.webp', sold: 4, rack: 'C1', cost: 2100, price: 3400, left: '14' },
  { name: 'Ikat silk, indigo', colour: '#2E3A87', img: '/landing/thumb-ikat-indigo.webp', sold: 4, rack: 'B5', cost: 4300, price: 6900, left: '5' }
];
const MONTHS = [['Jul', 38], ['Aug', 46], ['Sep', 52], ['Oct', 88], ['Nov', 61, true], ['Dec', 72]];

/** The saree's own photo as a small square; its colour shows behind it while the photo loads. */
function Thumb({ s, size }) {
  return <span className="lx-sw" style={{ background: s.colour, ...(size ? { width: size, height: size } : {}) }}>{s.img && <img src={s.img} alt="" loading="lazy" decoding="async" />}</span>;
}

/** The dashboard, as a computer window: the hero picture on wide screens. */
export function HeroWindow() {
  return (
    <OnSight className="lx-win" aria-hidden="true" amount={0.2}>
      <div className="lx-bar"><i /><i /><i /><span>Sri Lakshmi Silks · Main store</span></div>
      <div className="lx-app">
        <div className="lx-side">
          <b>scaleezy</b>
          {['Dashboard', 'Products', 'Orders'].map((s, i) => (
            <span key={s} className={i === 0 ? 'on' : ''}>{s}</span>
          ))}
        </div>
        <div className="lx-main">
          <div className="lx-top"><h4>Good evening, Lakshmi</h4><small>Saturday, 7 December</small></div>
          <div className="lx-kpis">
            <div className="lx-kpi"><small>Sales today</small><b><CountUp to={42350} /></b><em>9 bills, 3 online</em></div>
            <div className="lx-kpi"><small>Profit today</small><b><CountUp to={11920} /></b><em>after cost</em></div>
            <div className="lx-kpi"><small>Stock value</small><b><CountUp to={1842600} /></b><small>at cost</small></div>
            <div className="lx-kpi"><small>Running low</small><b>6 colours</b><small>2 on order</small></div>
          </div>
          <div className="lx-two">
            <div className="lx-panel">
              <h5>Sales by month</h5>
              <div className="lx-bars">{MONTHS.map(([m, h, online], i) => <i key={m} className={online ? 'o' : ''} style={{ height: `${h}%`, animationDelay: `${300 + i * 70}ms` }} />)}</div>
              <div className="lx-axis">{MONTHS.map(([m]) => <span key={m}>{m}</span>)}</div>
            </div>
            <div className="lx-panel">
              <h5>Selling fast this week</h5>
              {SAREES.map(s => (
                <div className="lx-row" key={s.name}><span><Thumb s={s} />{s.name}</span><small>{s.sold} sold</small></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </OnSight>
  );
}

/** A phone, with its screen drawn at 280 x 600 and scaled to whatever size the phone is (--k in landing.css). */
export function Phone({ children, className = '', phoneRef }) {
  return (
    <div className={`lx-phone ${className}`} ref={phoneRef}>
      <div className="lx-screen"><div className="lx-sc">{children}</div></div>
    </div>
  );
}

/** The dashboard as the app shows it on a phone. */
export function DashboardScreen() {
  return (
    <>
      <div className="lx-s-pad" style={{ paddingTop: 54 }}>
        <div className="lx-s-sub">Saturday, 7 December</div>
        <p className="lx-s-title" style={{ fontSize: 21 }}>Good evening, Lakshmi</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', border: '1px solid #E3E7E1', borderRadius: 12, marginTop: 14 }}>
          {[['Sales today', <CountUp key="a" to={42350} />, '9 bills'], ['Profit today', <CountUp key="b" to={11920} />, 'after cost'],
            ['Stock value', <CountUp key="c" to={1842600} />, 'at cost'], ['Running low', '6 colours', '2 on order']].map(([k, v, s], i) => (
            <div key={k} style={{ padding: '11px 12px', borderRight: i % 2 === 0 ? '1px solid #E3E7E1' : 0, borderTop: i > 1 ? '1px solid #E3E7E1' : 0 }}>
              <div className="lx-s-sub">{k}</div>
              <div style={{ fontSize: 18, fontWeight: 650, letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums' }}>{v}</div>
              <div style={{ fontSize: 11, color: '#1F7A3A' }}>{s}</div>
            </div>
          ))}
        </div>
        <div style={{ fontWeight: 600, margin: '18px 0 4px' }}>Selling fast this week</div>
        {SAREES.map(s => (
          <div className="lx-s-line" key={s.name} style={{ alignItems: 'center' }}>
            <span style={{ display: 'flex', alignItems: 'center' }}><Thumb s={s} size={24} />{s.name}</span>
            <span className="lx-s-sub">{s.sold}</span>
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, display: 'flex', justifyContent: 'space-around', padding: '10px 0 18px', borderTop: '1px solid #E3E7E1', background: '#fff', fontSize: 11, color: '#5B675E' }}>
        <b style={{ color: '#164B1E' }}>Home</b><span>Products</span><span>Scan</span><span>Orders</span><span>More</span>
      </div>
    </>
  );
}

/** The hero picture on a phone. */
export function HeroPhone() {
  return <Phone><DashboardScreen /></Phone>;
}

/** The stock section's one moment (7 Dec 2026, owner: "the scanning is not good, the section is too plain"): a phone's
 *  camera reads the saree's tag, a "found" card slides up on the phone, and the same saree's row lights up in the
 *  stock table beside it. Plays once when it comes into view; shown finished for anyone who asked for less motion. */
export function StockWindow() {
  const hit = SAREES[0];
  return (
    <OnSight className="lx-scanstage" aria-hidden="true" amount={0.3}>
      <Phone className="lx-scanphone">
        <div className="lx-cam">
          <img src={hit.img} alt="" loading="lazy" decoding="async" />
          <div className="lx-cam-tag">
            <small>PRD-0482</small>
            <div className="lx-cam-bars"><i className="lx-laser" /></div>
            <b>₹12,500</b>
          </div>
          <span className="lx-vf tl" /><span className="lx-vf tr" /><span className="lx-vf bl" /><span className="lx-vf br" />
          <div className="lx-cam-hint">Point at the tag</div>
          <div className="lx-sheet">
            <Thumb s={hit} size={54} />
            <div><b>{hit.name}</b><span>Rack {hit.rack} · {hit.left} left</span></div>
            <strong>{inr(hit.price)}</strong>
          </div>
        </div>
      </Phone>
      <div className="lx-win">
        <div className="lx-bar"><i /><i /><i /><span>Inventory · Main store</span></div>
        <div className="lx-scanbox">
          <table className="lx-tbl">
            <thead><tr><th>Product</th><th>Rack</th><th className="wide">Cost</th><th className="wide">Price</th><th className="wide">You make</th><th>Left</th></tr></thead>
            <tbody>
              {SAREES.map((s, i) => (
                <tr key={s.name} className={`${s.low ? 'low' : ''} ${i === 0 ? 'lx-found' : ''}`}>
                  <td><span style={{ display: 'flex', alignItems: 'center' }}><Thumb s={s} />{s.name}</span></td>
                  <td>{s.rack}</td>
                  <td className="wide">{inr(s.cost)}</td>
                  <td className="wide">{inr(s.price)}</td>
                  <td className="wide">{Math.round((1 - s.cost / s.price) * 100)}%</td>
                  <td>{s.left}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </OnSight>
  );
}

/* ---------- The screens the phone turns through (each drawn at 280 x 600) ---------- */

// A UPI code that looks like one: three corner squares and a fixed pattern (not a real, payable code).
const QR = (() => {
  const n = 15; let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const corner = (x, y) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([cx, cy]) => {
    const dx = x - cx, dy = y - cy;
    if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return false;
    return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx > 1 && dx < 5 && dy > 1 && dy < 5);
  });
  const inCorner = (x, y) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([cx, cy]) => x - cx >= 0 && y - cy >= 0 && x - cx <= 7 && y - cy <= 7);
  return Array.from({ length: n * n }, (_, i) => { const x = i % n, y = Math.floor(i / n); return inCorner(x, y) ? corner(x, y) : rnd() > 0.52; });
})();

export function CounterScreen() {
  return (
    <div className="lx-s-pad">
      <p className="lx-s-title">Counter 1</p>
      <div className="lx-s-sub">Bill for Kavya Reddy</div>
      <div style={{ marginTop: 12 }}>
        <div className="lx-s-line"><span>Kanchi pattu, rani pink</span><span>₹12,500</span></div>
        <div className="lx-s-line"><span>Blouse stitching</span><span>₹1,200</span></div>
      </div>
      <div className="lx-s-total"><span>To pay</span><span>₹13,700</span></div>
      <div style={{ textAlign: 'center', fontSize: 12, color: '#5B675E', marginTop: 6 }}>Scan to pay with any UPI app</div>
      <div className="lx-qr">{QR.map((on, i) => <i key={i} style={{ opacity: on ? 1 : 0 }} />)}</div>
      <div className="lx-paid"><i>✓</i><span>Paid by UPI<br /><small style={{ fontWeight: 400, opacity: .85 }}>Stock updated, bill sent</small></span></div>
    </div>
  );
}

export function WhatsAppScreen() {
  return (
    <div className="lx-wa">
      <div className="lx-wa-head">Sri Lakshmi Silks<small>Business account</small></div>
      <div className="lx-msgs">
        <div className="lx-typing"><i /><i /><i /></div>
        <div className="lx-msg" style={{ animationDelay: '900ms' }}>Thank you for shopping with us, <b>Kavya</b>.
          <div className="lx-bill">
            <div><span>Kanchi pattu, rani pink</span><span>₹12,500</span></div>
            <div><span>Blouse stitching</span><span>₹1,200</span></div>
            <div style={{ fontWeight: 600 }}><span>Paid by UPI</span><span>₹13,700</span></div>
          </div>
          <span className="lk">View your bill</span><span className="t">6:42 pm</span>
        </div>
        <div className="lx-msg" style={{ animationDelay: '1500ms' }}>You earned <b>137 points</b>. You have 412 now, worth ₹412 on your next visit.<span className="t">6:42 pm</span></div>
        <div className="lx-msg lx-msg-photo" style={{ animationDelay: '2000ms' }}>
          <img src="/landing/look-banarasi-red.webp" alt="" loading="lazy" decoding="async" />
          New this week: Banarasi silk, ruby red. <b>₹11,200</b><span className="t">6:43 pm</span>
        </div>
      </div>
      <div className="lx-wa-bar"><span>Message</span><i /></div>
    </div>
  );
}

// The pieces in the reel: real photos (the owner's own, and the looks the owner generated for the launch).
const PIECES = [
  ['Organza saree', '₹9,800', '/landing/saree-organza-pink.webp', '50% 18%'],
  ['Banarasi silk', '₹11,200', '/landing/look-banarasi-red.webp', '50% 12%'],
  ['Lehenga', '₹24,500', '/landing/look-lehenga-blush.webp', '50% 12%'],
  ['Anarkali', '₹8,900', '/landing/look-anarkali-teal.webp', '50% 12%']
];
function ReelScreen() {
  return (
    <div className="lx-s-pad">
      <div className="lx-s-sub">Sri Lakshmi Silks</div>
      <p className="lx-s-title">From our Diwali reel</p>
      <div className="lx-s-sub">4 pieces, tap one to buy or try it on</div>
      <div className="lx-reel-grid">
        {PIECES.map(([n, p, src, pos], i) => (
          <div className="lx-piece" key={n} style={{ animationDelay: `${150 + i * 110}ms` }}>
            <img className="img" src={src} alt="" loading="lazy" decoding="async" style={{ width: '100%', objectFit: 'cover', objectPosition: pos, display: 'block' }} />
            <div><b>{n}</b>{p}{i === 0 ? <span style={{ color: '#B3261E' }}> · 2 left</span> : null}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TryOnScreen() {
  return (
    <div className="lx-s-pad lx-s-col">
      <p className="lx-s-title">Try it on</p>
      <div className="lx-s-sub">Banarasi silk saree, coral</div>
      <div className="lx-try">
        {/* The same woman, the same photo: first as she took it, then wearing the saree. */}
        <figure><img src="/landing/tryon-before.webp" alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 20%', display: 'block' }} /><figcaption>Your photo</figcaption></figure>
        <figure><img src="/landing/tryon-after.webp" alt="" loading="lazy" decoding="async" className="lx-drape" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 20%', display: 'block' }} /><figcaption>Wearing it</figcaption></figure>
      </div>
      <div style={{ marginTop: 'auto', paddingTop: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div style={{ height: 42, borderRadius: 99, background: '#164B1E', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 600 }}>Add to bag</div>
        <div style={{ height: 42, borderRadius: 99, border: '1px solid #E3E7E1', display: 'grid', placeItems: 'center', fontWeight: 600 }}>Try another</div>
      </div>
      <div className="lx-s-sub" style={{ marginTop: 10, textAlign: 'center' }}>In the phone's browser. No app to install.</div>
    </div>
  );
}

/** Drawn 600 x 280: the phone lies on its side for this one. */
function DayBookScreen() {
  const bars = [18, 26, 22, 40, 34, 52, 46, 60, 38, 72, 56, 64];
  return (
    <div className="lx-land">
      <div className="lx-db">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <p className="lx-s-title">Day Book · Saturday</p>
          <span className="lx-chip">Sent to your WhatsApp at 10:00 pm</span>
        </div>
        <div className="lx-db-nums">
          <div><small>Sales</small><b>₹42,350</b></div>
          <div><small>Profit</small><b>₹11,920</b></div>
          <div><small>Cash in the drawer</small><b>₹9,600</b></div>
          <div><small>Running low</small><b>6 colours</b></div>
        </div>
        <div className="lx-db-bars">{bars.map((h, i) => <i key={i} className={i % 4 === 2 ? 'o' : ''} style={{ height: `${h}%`, animationDelay: `${400 + i * 40}ms` }} />)}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#5B675E', marginTop: 4 }}><span>10 am</span><span>2 pm</span><span>6 pm</span><span>9 pm</span></div>
      </div>
    </div>
  );
}

/** ScaleEzy Store: one piece on the shop's own website, laid out like a real product page (owner, 7 Dec: "don't
 *  fill it, it should show like a product"). */
export function StoreScreen({ eager = false }) {
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '46px 16px 10px', borderBottom: '1px solid #E3E7E1', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <b style={{ fontSize: 15, letterSpacing: '-.01em' }}>Sri Lakshmi Silks</b><span className="lx-s-sub">Bag (1)</span>
      </div>
      {/* The owner's own photo (7 Dec 2026, "use this"). */}
      <img src="/landing/saree-organza-pink.webp" alt="" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async"
        width="760" height="1013" style={{ flex: 1, minHeight: 0, width: '100%', height: 'auto', objectFit: 'cover', objectPosition: '50% 12%', display: 'block' }} />
      <div style={{ padding: '14px 16px 18px' }}>
        <b style={{ fontSize: 17, fontWeight: 650, display: 'block' }}>Organza saree, rose pink</b>
        <span className="lx-s-sub">Zari embroidered border · 2 left</span>
        <div style={{ fontSize: 19, fontWeight: 700, margin: '6px 0 10px' }}>₹9,800</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div style={{ height: 42, borderRadius: 99, background: '#164B1E', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 600 }}>Add to bag</div>
          <div style={{ height: 42, borderRadius: 99, border: '1px solid #E3E7E1', display: 'grid', placeItems: 'center', fontWeight: 600 }}>Try it on</div>
        </div>
      </div>
    </div>
  );
}

const BOUGHT = [['/landing/thumb-kanchi-rani-pink.webp', 'Kanchi pattu, rani pink', '2 Dec · ₹12,500'], ['/landing/thumb-banarasi-peacock.webp', 'Banarasi georgette, peacock', '18 Nov · ₹8,500']];
/** ScaleEzy CRM: one customer, everything about them in one place. */
export function CrmScreen() {
  const rows = [['Bills', '14, last on 2 Dec'], ['Spent with you', '₹1,86,400'], ['Points', '412, worth ₹412'], ['Store credit', '₹1,450'], ['Likes', 'Kanchi silk, pinks, wedding']];
  return (
    <div className="lx-s-pad lx-s-col">
      <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#F2F4EF', display: 'grid', placeItems: 'center', fontWeight: 700, color: '#164B1E', fontSize: 18 }}>KR</div>
      <p className="lx-s-title" style={{ marginTop: 10 }}>Kavya Reddy</p>
      <div className="lx-s-sub">+91 98480 22301 · Hyderabad</div>
      <div style={{ marginTop: 12 }}>
        {rows.map(([k, v], i) => (
          <div className="lx-s-line" key={k} style={{ animation: 'lxRise 300ms cubic-bezier(.16,1,.3,1) both', animationDelay: `${120 + i * 90}ms` }}><span className="lx-s-sub" style={{ fontSize: 12.5 }}>{k}</span><span style={{ fontWeight: 600 }}>{v}</span></div>
        ))}
      </div>
      <div style={{ marginTop: 14, fontSize: 12.5, fontWeight: 600 }}>Last bought</div>
      {BOUGHT.map(([src, name, when], i) => (
        <div key={name} style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8, animation: 'lxRise 300ms cubic-bezier(.16,1,.3,1) both', animationDelay: `${600 + i * 100}ms` }}>
          <img src={src} alt="" loading="lazy" decoding="async" style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover', display: 'block' }} />
          <span style={{ fontSize: 12.5, lineHeight: 1.3 }}><b style={{ fontWeight: 600, display: 'block' }}>{name}</b><span className="lx-s-sub">{when}</span></span>
        </div>
      ))}
      <div style={{ marginTop: 'auto', height: 44, borderRadius: 99, background: '#164B1E', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 600 }}>Send an offer on WhatsApp</div>
    </div>
  );
}

/** ScaleEzy Logistics: today's online orders, packed and sent. */
export function LogisticsScreen() {
  const orders = [['SO-1042', 'Meera Iyer, Chennai', 'Shipped', '#1F7A3A'], ['SO-1041', 'Anjali Rao, Pune', 'Packed', '#164B1E'], ['SO-1039', 'Divya Nair, Kochi', 'To pack', '#B45309']];
  return (
    <div className="lx-s-pad lx-s-col">
      <div className="lx-s-sub">Logistics · today</div>
      <p className="lx-s-title">3 online orders</p>
      <div style={{ marginTop: 12 }}>
        {orders.map(([no, who, st, c], i) => (
          <div className="lx-s-line" key={no} style={{ alignItems: 'center', animation: 'lxRise 300ms cubic-bezier(.16,1,.3,1) both', animationDelay: `${120 + i * 110}ms` }}>
            <span><b style={{ fontWeight: 600, display: 'block' }}>{no}</b><span className="lx-s-sub">{who}</span></span>
            <span style={{ color: c, fontWeight: 600, fontSize: 12 }}>{st}</span>
          </div>
        ))}
      </div>
      <figure style={{ margin: '14px 0 0', borderRadius: 12, overflow: 'hidden', position: 'relative', flex: 1, minHeight: 0 }}>
        <img src="/landing/parcel.webp" alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        <figcaption style={{ position: 'absolute', left: 8, bottom: 8, fontSize: 11, fontWeight: 600, background: '#fff', borderRadius: 6, padding: '2px 6px' }}>SO-1041 · packed, label printed</figcaption>
      </figure>
      <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: '#F2F4EF', fontSize: 12 }}>Pick the box, print the label, hand it over. The order moves on by itself.</div>
    </div>
  );
}

export const STORY = [
  { key: 'pay', step: 'Pay', kicker: 'ScaleEzy POS', title: 'Scan, show the code, done.', text: 'The bill is ready as the tag is scanned. The customer pays by UPI, cash or card, and the stock comes off by itself.', Screen: CounterScreen },
  { key: 'bill', step: 'Bill', kicker: 'ScaleEzy POS', title: 'The bill reaches their phone.', text: 'Before they reach the door: the bill on WhatsApp, and the points they earned for next time.', Screen: WhatsAppScreen },
  { key: 'reel', step: 'Reels', kicker: 'ScaleEzy Store', title: 'Your own online store.', text: 'Like Shopify, but on the same stock as your counter. Every reel gets one link with the pieces in it, and online orders are paid by UPI straight to you.', Screen: ReelScreen },
  { key: 'try', step: 'Try on', kicker: 'ScaleEzy Store', title: 'They see it on themselves.', text: 'Shoppers try a saree on their own photo, in about a minute, in their phone’s browser.', Screen: TryOnScreen },
  { key: 'ship', step: 'Ship', kicker: 'ScaleEzy Logistics', title: 'Packed and on its way.', text: 'Online orders are packed, labelled and handed to the courier, and each order moves on by itself.', Screen: LogisticsScreen },
  { key: 'crm', step: 'Customers', kicker: 'ScaleEzy CRM', title: 'Bring them back.', text: 'Every customer in one place: what they bought, their points and store credit, and offers on WhatsApp.', Screen: CrmScreen },
  { key: 'day', step: 'Day Book', kicker: 'ScaleEzy Inventory', title: 'The day, added up at 10 pm.', text: 'Sales, profit, cash in the drawer and what is running low reach your WhatsApp every night, at the time you choose.', Screen: DayBookScreen, landscape: true }
];
