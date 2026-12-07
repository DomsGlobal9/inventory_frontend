import React, { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';

/**
 * The product, rebuilt in code for the landing page (7 Dec 2026): sample saree-shop data, never a real shop's or the
 * test shop's. Drawn rather than screenshotted so it follows light and dark, stays sharp, and loads instantly.
 * Every picture is aria-hidden: the words around it say the same thing.
 */

const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** A number that counts up once, the first time it is seen. Shown finished for anyone who asked for less motion. */
export function CountUp({ to, money = true, ms = 1100 }) {
  const ref = useRef(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  const still = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!seen) return undefined;
    if (still) { setN(to); return undefined; }
    let raf; const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      setN(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [seen, still, to, ms]);
  return <span ref={ref}>{money ? inr(n) : Math.round(n).toLocaleString('en-IN')}</span>;
}

/** Adds lx-in to its child the first time it is a third on screen: the CSS starts that picture's one animation. */
export function OnSight({ children, className = '', amount = 0.35, as: Tag = 'div', ...rest }) {
  const ref = useRef(null);
  const seen = useInView(ref, { once: true, amount });
  return <Tag ref={ref} className={`${className} ${seen ? 'lx-in' : ''}`} {...rest}>{children}</Tag>;
}

const SAREES = [
  { name: 'Kanchi pattu, rani pink', colour: '#C2185B', sold: 7, rack: 'B2', cost: 8200, price: 12500, left: '2 of 6', low: true },
  { name: 'Banarasi georgette, peacock', colour: '#0E6E7A', sold: 5, rack: 'A4', cost: 5600, price: 8500, left: '9' },
  { name: 'Gadwal cotton, mustard', colour: '#D99A1E', sold: 4, rack: 'C1', cost: 2100, price: 3400, left: '14' },
  { name: 'Ikat silk, indigo', colour: '#2E3A87', sold: 4, rack: 'B5', cost: 4300, price: 6900, left: '5' }
];
const MONTHS = [['Jul', 38], ['Aug', 46], ['Sep', 52], ['Oct', 88], ['Nov', 61, true], ['Dec', 72]];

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
                <div className="lx-row" key={s.name}><span><span className="lx-sw" style={{ background: s.colour }} />{s.name}</span><small>{s.sold} sold</small></div>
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
            <span style={{ display: 'flex', alignItems: 'center' }}><span className="lx-sw" style={{ background: s.colour, width: 20, height: 26 }} />{s.name}</span>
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

/** Inventory, with a scan line passing over it once and the piece that is running low lighting up. */
export function StockWindow() {
  return (
    <OnSight className="lx-win" aria-hidden="true">
      <div className="lx-bar"><i /><i /><i /><span>Inventory · Main store</span></div>
      <div className="lx-scanbox">
        <span className="lx-scan" />
        <table className="lx-tbl">
          <thead><tr><th>Product</th><th>Rack</th><th className="wide">Cost</th><th className="wide">Price</th><th className="wide">You make</th><th>Left</th></tr></thead>
          <tbody>
            {SAREES.map(s => (
              <tr key={s.name} className={s.low ? 'low' : ''}>
                <td><span style={{ display: 'flex', alignItems: 'center' }}><span className="lx-sw" style={{ background: s.colour }} />{s.name}</span></td>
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
        <div className="lx-msg" style={{ animationDelay: '1000ms' }}>Thank you for shopping with us, <b>Kavya</b>.
          <div className="lx-bill">
            <div><span>Kanchi pattu, rani pink</span><span>₹12,500</span></div>
            <div><span>Blouse stitching</span><span>₹1,200</span></div>
            <div style={{ fontWeight: 600 }}><span>Paid by UPI</span><span>₹13,700</span></div>
          </div>
          <span className="lk">View your bill</span><span className="t">6:42 pm</span>
        </div>
        <div className="lx-msg" style={{ animationDelay: '1700ms' }}>You earned <b>137 points</b>. You have 412 now, worth ₹412 on your next visit.<span className="t">6:42 pm</span></div>
      </div>
    </div>
  );
}

const PIECES = [
  ['Kanchi pattu', '₹12,500', 'linear-gradient(160deg,#C2185B 0 55%,#8E1243 55% 60%,#C2185B 60%)'],
  ['Banarasi georgette', '₹8,500', 'linear-gradient(160deg,#0E6E7A 0 55%,#08525B 55% 60%,#0E6E7A 60%)'],
  ['Gadwal cotton', '₹3,400', 'linear-gradient(160deg,#D99A1E 0 55%,#A9740E 55% 60%,#D99A1E 60%)'],
  ['Ikat silk', '₹6,900', 'repeating-linear-gradient(135deg,#2E3A87 0 10px,#EFE6D2 10px 13px,#2E3A87 13px 22px)']
];
function ReelScreen() {
  return (
    <div className="lx-s-pad">
      <div className="lx-s-sub">Sri Lakshmi Silks</div>
      <p className="lx-s-title">From our Diwali reel</p>
      <div className="lx-s-sub">4 pieces, tap one to buy or try it on</div>
      <div className="lx-reel-grid">
        {PIECES.map(([n, p, bg], i) => (
          <div className="lx-piece" key={n} style={{ animationDelay: `${150 + i * 110}ms` }}>
            <div className="img" style={{ background: bg }} />
            <div><b>{n}</b>{p}{i === 0 ? <span style={{ color: '#B3261E' }}> · 2 left</span> : null}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Figure({ drape }) {
  return (
    <svg viewBox="0 0 120 300" width="100%" height="100%" aria-hidden="true">
      <circle cx="60" cy="52" r="20" fill="#C9A27E" />
      <path d="M38 52c0-16 10-28 22-28s22 12 22 28c-4-10-12-14-22-14s-18 4-22 14z" fill="#2B1D14" />
      <path d="M44 80h32l10 60-6 140H40l-6-140z" fill={drape ? 'none' : '#B8C2BA'} />
      {drape && (
        <g className="lx-drape">
          <path d="M44 80h32l12 64-8 136H40l-8-136z" fill="#C2185B" />
          <path d="M76 80l14 60-30 40-16-24 28-30z" fill="#8E1243" />
          <path d="M32 266h56v14H32z" fill="#E5B848" />
          <path d="M82 92l6 40-4 4-6-40z" fill="#E5B848" />
        </g>
      )}
    </svg>
  );
}
export function TryOnScreen() {
  return (
    <div className="lx-s-pad">
      <p className="lx-s-title">Try it on</p>
      <div className="lx-s-sub">Kanchi pattu, rani pink</div>
      <div className="lx-try">
        <figure><Figure /><figcaption>Your photo</figcaption></figure>
        <figure><Figure drape /><figcaption>Wearing it</figcaption></figure>
      </div>
      <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div style={{ height: 42, borderRadius: 99, background: '#164B1E', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 600 }}>Add to bag</div>
        <div style={{ height: 42, borderRadius: 99, border: '1px solid #E3E7E1', display: 'grid', placeItems: 'center', fontWeight: 600 }}>Try another</div>
      </div>
      <div className="lx-s-sub" style={{ marginTop: 10, textAlign: 'center' }}>In the phone's browser. No app to install.</div>
    </div>
  );
}

function OrderScreen() {
  const steps = [['Order placed', 'From your reel link · 12:30 pm', true], ['Paid by UPI', '₹8,500, straight to your account', true], ['Stock held for her', 'Nobody at the counter can sell it', true], ['Packed', 'Ready for the courier', false]];
  return (
    <div className="lx-s-pad">
      <div className="lx-s-sub">Orders · Online</div>
      <p className="lx-s-title">Banarasi georgette, peacock</p>
      <div className="lx-s-sub">Meera Iyer · Chennai</div>
      <div style={{ marginTop: 14, borderTop: '1px solid #E3E7E1' }}>
        {steps.map(([t, s, done], i) => (
          <div key={t} className={`lx-order-step ${done ? 'done' : ''}`} style={{ animationDelay: `${200 + i * 260}ms` }}><i /><div><b style={{ fontWeight: 600 }}>{t}</b><small>{s}</small></div></div>
        ))}
      </div>
      <div style={{ marginTop: 10, padding: 12, borderRadius: 12, background: '#F2F4EF', fontSize: 12 }}>The same list as the counter: one place for every sale.</div>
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

/** ScaleEzy Store: one piece on the shop's own website. */
export function StoreScreen() {
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '46px 16px 10px', borderBottom: '1px solid #E3E7E1', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <b style={{ fontSize: 15, letterSpacing: '-.01em' }}>Sri Lakshmi Silks</b><span className="lx-s-sub">Bag (1)</span>
      </div>
      {/* A real photo (from the TryOn landing page, the owner's own), cropped to the one saree. */}
      <img src="/landing/saree-organza-rose.webp" alt="" loading="lazy" decoding="async"
        style={{ flex: 1, minHeight: 0, width: '100%', objectFit: 'cover', objectPosition: '50% 22%', display: 'block' }} />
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

/** ScaleEzy CRM: one customer, everything about them in one place. */
export function CrmScreen() {
  const rows = [['Bills', '14, last on 2 Dec'], ['Spent with you', '₹1,86,400'], ['Points', '412, worth ₹412'], ['Store credit', '₹1,450'], ['Likes', 'Kanchi silk, pinks, wedding']];
  return (
    <div className="lx-s-pad">
      <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#F2F4EF', display: 'grid', placeItems: 'center', fontWeight: 700, color: '#164B1E', fontSize: 18 }}>KR</div>
      <p className="lx-s-title" style={{ marginTop: 10 }}>Kavya Reddy</p>
      <div className="lx-s-sub">+91 98480 22301 · Hyderabad</div>
      <div style={{ marginTop: 12 }}>
        {rows.map(([k, v], i) => (
          <div className="lx-s-line" key={k} style={{ animation: 'lxRise 300ms cubic-bezier(.16,1,.3,1) both', animationDelay: `${120 + i * 90}ms` }}><span className="lx-s-sub" style={{ fontSize: 12.5 }}>{k}</span><span style={{ fontWeight: 600 }}>{v}</span></div>
        ))}
      </div>
      <div style={{ marginTop: 14, height: 44, borderRadius: 99, background: '#164B1E', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 600 }}>Send an offer on WhatsApp</div>
    </div>
  );
}

/** ScaleEzy Logistics: today's online orders, packed and sent. */
export function LogisticsScreen() {
  const orders = [['SO-1042', 'Meera Iyer, Chennai', 'Shipped', '#1F7A3A'], ['SO-1041', 'Anjali Rao, Pune', 'Packed', '#164B1E'], ['SO-1039', 'Divya Nair, Kochi', 'To pack', '#B45309']];
  return (
    <div className="lx-s-pad">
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
      <div style={{ marginTop: 14, padding: 12, borderRadius: 12, background: '#F2F4EF', fontSize: 12 }}>Pick the box, print the label, hand it over. The order moves on by itself.</div>
    </div>
  );
}

export const STORY = [
  { key: 'pay', step: 'Pay', kicker: 'ScaleEzy POS', title: 'Scan, show the code, done.', text: 'The bill is ready as the tag is scanned. The customer pays by UPI, cash or card, and the stock comes off by itself.', Screen: CounterScreen },
  { key: 'bill', step: 'Bill', kicker: 'On their WhatsApp', title: 'The bill reaches their phone.', text: 'Before they reach the door: the bill, and the points they earned for next time.', Screen: WhatsAppScreen },
  { key: 'reel', step: 'Reels', kicker: 'ScaleEzy Store', title: 'Every reel sells.', text: 'Each reel gets one link with the pieces in it. Shoppers buy from it, and what is sold online comes off the same stock.', Screen: ReelScreen },
  { key: 'try', step: 'Try on', kicker: 'ScaleEzy Store', title: 'They see it on themselves.', text: 'Shoppers try a saree on their own photo, in about a minute, in their phone’s browser.', Screen: TryOnScreen },
  { key: 'order', step: 'Orders', kicker: 'ScaleEzy Store', title: 'Paid to you. Held for them.', text: 'Online orders are paid by UPI straight to you, the piece is held so the counter cannot sell it twice, and it sits in the same list as every other sale.', Screen: OrderScreen },
  { key: 'day', step: 'Day Book', kicker: 'At 10 pm', title: 'The day, added up.', text: 'Sales, profit, cash in the drawer and what is running low reach your WhatsApp every night, at the time you choose.', Screen: DayBookScreen, landscape: true }
];
