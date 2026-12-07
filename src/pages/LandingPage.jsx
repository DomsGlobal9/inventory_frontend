import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { useAuth } from '../context/AuthContext';
import BrandLockup from '../components/BrandLockup';
import { HeroWindow, HeroPhone, StockWindow, Phone, StoreScreen } from './landing/pictures';
import PhoneStory from './landing/PhoneStory';
import Lineup from './landing/Lineup';
import './landing/landing.css';

/**
 * The public landing page (redesigned 7 Dec 2026; the rules are in frontend/DESIGN.md).
 *
 * The owner: "should not look like an AI thing, square boxes; like Apple and the best SaaS products", with "creative
 * animations", and the phone "rotating to a new screen". So: one idea per screen, a big headline, the product shown
 * large and moving for a reason, and no grids of cards. Kept exactly as it was: the closing square ("Ready to know
 * exactly what you are holding?") with the shop things floating round it.
 *
 * Nothing on this page is a claim about customers, numbers or prices: the shop in the pictures is sample data.
 */

const FAQS = [
  {
    q: 'Do I have to enter what my stock cost?',
    a: 'No. You can add products with just a quantity and start using it today. Stock you have not costed is valued at what it sells for, and the app tells you how many units that applies to, so you always know which part of the figure is solid. Add the cost whenever you like and it will value what you are already holding.'
  },
  {
    q: 'What happens to stock I already have when I start?',
    a: 'You enter it as opening stock, with a cost if you know it. If you do not know it yet, the pieces are counted but left unvalued rather than recorded as free, and your first purchase at a real price will not be dragged down by them.'
  },
  {
    q: 'Can two of my shops share one account?',
    a: 'Yes. Add a location for each shop. Stock, prices and reorder levels are kept per location, transfers move stock between them, and the dashboard shows both the shop you are standing in and the business as a whole.'
  },
  {
    q: 'Can my staff see everything?',
    a: 'Only what you allow. Roles decide who can change prices, receive stock, see costs or manage the team, and what they do is recorded in the activity feed.'
  },
  {
    q: 'What is the try-on for?',
    a: 'A customer scans a code on the garment and sees it on themselves, from their own photo, in about a minute. It works in any phone browser with no app and no sign-up. You are charged per try-on and can see the count at any time.'
  },
  {
    q: 'Can I sell online as well as in the shop?',
    a: 'Yes. Your catalogue becomes a shop page you share as a link. Customers pay online into your own account, or when the parcel arrives, and online orders land in the same Orders list as the counter, with the stock held for them.'
  },
  {
    q: 'Does it work on a phone?',
    a: 'Yes. Every screen works in a phone browser, including scanning barcodes and shelf labels with the camera. Nothing to install.'
  },
  {
    q: 'Is my data separate from other businesses?',
    a: 'Yes, and it is checked rather than assumed. Every request carries the business it belongs to, and the tests that ship with this product try to reach one shop’s data from another and require it to fail.'
  }
];

/**
 * What drifts around the closing panel (kept as it was).
 *
 * The things a clothing shop actually handles -- a garment, a spool, a price tag, a parcel, a
 * receipt, a phone. Emoji rather than illustrations: already on every device, nothing to load,
 * sharp at any size, and no asset that can go missing. Positions are percentages of the panel
 * and several sit past its edge, so it reads as depth rather than as stickers in a border.
 */
const DRIFTERS = [
  { icon: '🧵', left: '3%',  top: '16%', rot: -14, min: 26, vw: 3.4, max: 52 },
  { icon: '👗', left: '11%', top: '58%', rot: 10,  min: 30, vw: 4.0, max: 62 },
  { icon: '👜', left: '-2%', top: '76%', rot: -8,  min: 26, vw: 3.4, max: 52 },
  { icon: '🧣', left: '21%', top: '6%',  rot: 16,  min: 22, vw: 2.9, max: 44 },
  { icon: '📦', left: '4%',  top: '38%', rot: 8,   min: 24, vw: 3.1, max: 48 },
  { icon: '🏷', left: '84%', top: '12%', rot: 12,  min: 26, vw: 3.4, max: 52 },
  { icon: '📱', left: '92%', top: '44%', rot: -10, min: 26, vw: 3.4, max: 52 },
  { icon: '🧾', left: '78%', top: '72%', rot: -16, min: 24, vw: 3.1, max: 48 },
  { icon: '👠', left: '90%', top: '82%', rot: 14,  min: 26, vw: 3.4, max: 52 },
  { icon: '✂️', left: '73%', top: '30%', rot: -6, min: 20, vw: 2.6, max: 40 }
];

const FACTS = [
  ['Find it in a second', 'Scan the tag with any phone camera, or type half a name.'],
  ['Buy before you run out', 'Purchase orders go to your supplier on WhatsApp. What arrives is counted in.'],
  ['Every branch, one stock', 'Move pieces between branches and godowns. Each one keeps its own count.']
];

const INDIA = [
  ['GST done right', 'Sarees at 5%. Stitched pieces at 5% or 18% by the piece, worked out on every bill.'],
  ['Rupees, the Indian way', '₹18,42,600, not ₹1,842,600. Lakhs and crores everywhere.'],
  ['Your language', 'Help in English, Hindi, Telugu, Tamil and Kannada.'],
  ['Your phone is enough', 'Every screen works in a phone browser. Nothing to install.']
];

/** The headline, a word at a time: the page's one load moment. */
function Rising({ lines }) {
  const still = useReducedMotion();
  let n = 0;
  return lines.map((line, li) => (
    <React.Fragment key={li}>
      {line.split(' ').map((w) => {
        const i = n++;
        return (
          <React.Fragment key={i}>
            <motion.span className="lx-word" initial={still ? false : { opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.08 + i * 0.07, ease: [0.16, 1, 0.3, 1] }}>{w}</motion.span>{' '}
          </React.Fragment>
        );
      })}
      {li < lines.length - 1 && <br />}
    </React.Fragment>
  ));
}

/** Words that settle in once, as their section arrives. */
function Arrive({ children, delay = 0, ...rest }) {
  const still = useReducedMotion();
  return (
    <motion.div initial={still ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }} {...rest}>
      {children}
    </motion.div>
  );
}

export default function LandingPage() {
  // Someone already signed in has no use for the sales pitch. Wait for the session check first, so a signed-in
  // visitor is not flashed the marketing page on every reload.
  const { isAuthenticated, isLoading } = useAuth();
  const [openFaq, setOpenFaq] = useState(null);

  // Every hook stays ABOVE the early return below: a signed-in visitor takes the Navigate branch, and a hook skipped
  // on one render is "Rendered fewer hooks than expected" -- the whole page in the error boundary.
  //
  // The page scrolls inside its own box (the app gives html and body overflow: hidden), so the nav and the phone
  // story listen to this box, never to window.
  const scrollerRef = useRef(null);
  const lastY = useRef(0);
  const [navHidden, setNavHidden] = useState(false);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return undefined;
    const onScroll = () => {
      const y = el.scrollTop;
      const delta = y - lastY.current;
      // The bar steps aside on the way down and comes back on the way up; never hidden in the first screenful,
      // and tiny trackpad jitters are ignored.
      if (y < 96) setNavHidden(false);
      else if (Math.abs(delta) > 6) setNavHidden(delta > 0);
      lastY.current = y;
    };
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [isLoading, isAuthenticated]);

  if (!isLoading && isAuthenticated) return <Navigate to="/dashboard" replace />;

  const goTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div ref={scrollerRef} className="lx lp" style={{ height: '100vh', overflowY: 'auto', overflowX: 'hidden', position: 'relative' }}>
      <Helmet>
        <title>Scaleezy: stock, billing, WhatsApp and an online shop for clothing shops</title>
        <meta name="description" content="Scaleezy runs a saree shop or clothing boutique in one app: stock on every rack, the billing counter with UPI, bills on WhatsApp, an online shop with reel links and try-on, and the Day Book at 10 pm." />
        <meta name="keywords" content="saree shop software, boutique billing software, clothing inventory, UPI billing, WhatsApp bill, virtual try on" />
        <meta property="og:title" content="Scaleezy: your whole shop, one app" />
        <meta property="og:description" content="Stock, the billing counter, WhatsApp and your online shop, made for saree shops and clothing boutiques." />
      </Helmet>

      <nav className={`lx-nav ${navHidden ? 'is-hidden' : ''}`} aria-label="Main">
        <Link to="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', flexShrink: 0 }} aria-label="Scaleezy home">
          <BrandLockup size="md" />
        </Link>
        <div className="lx-nav-links">
          <button type="button" className="lx-quiet lx-wide" onClick={() => goTo('how')}>How it works</button>
          <button type="button" className="lx-quiet lx-wide" onClick={() => goTo('faq')}>Questions</button>
          <Link to="/login" className="lx-quiet">Log in</Link>
          <Link to="/signup" className="lx-btn sm">Start free</Link>
        </div>
      </nav>

      <main>
                <section className="lx-hero">
          <div className="lx-hero-grid">
            <div className="lx-hero-words">
              <h1 className="lx-h1"><Rising lines={['Your whole shop.', 'One app.']} /></h1>
              <Arrive delay={0.4}>
                <p className="lx-lead">Stock, the billing counter, your own online store and WhatsApp, in one app made for saree shops and clothing boutiques.</p>
                <div className="lx-acts">
                  <Link to="/signup" className="lx-btn">Start free <ArrowRight size={17} aria-hidden="true" /></Link>
                  <button type="button" className="lx-link" onClick={() => goTo('how')}>See how it works</button>
                </div>
              </Arrive>
            </div>
            {/* The computer and the phone together: the shop's dashboard, and its ScaleEzy Store page in front. */}
            <motion.div className="lx-hero-art" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}>
              <div className="lx-hero-desk"><HeroWindow /></div>
              <motion.div className="lx-hero-front" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.85, ease: [0.16, 1, 0.3, 1] }}>
                <Phone><StoreScreen /></Phone>
              </motion.div>
              <div className="lx-hero-phone"><HeroPhone /></div>
            </motion.div>
          </div>
        </section>

        {/* The products, by name. */}
        <Lineup />

        {/* Stock */}
        <section className="lx-sec" aria-labelledby="lx-stock">
          <div className="lx-wrap">
            <div className="lx-split">
              <Arrive className="lx-split-words">
                <h2 className="lx-h2" id="lx-stock">Every piece, counted. Every rack, known.</h2>
                <p className="lx-lead">Each saree has its own barcode, its own place on a rack, and a history nobody can rub out. Scan it and you know what it cost, what it sells for and how many are left.</p>
              </Arrive>
              <StockWindow />
            </div>
            <div className="lx-facts">
              {FACTS.map(([h, p], i) => (
                <Arrive key={h} className="lx-fact" delay={i * 0.08}><h3>{h}</h3><p>{p}</p></Arrive>
              ))}
            </div>
          </div>
        </section>

        {/* The phone that turns round by itself: counter, WhatsApp, reels, try-on, online orders, the Day Book. */}
        <PhoneStory scrollerRef={scrollerRef} />

        {/* Made for Indian shops */}
        <section className="lx-sec" aria-labelledby="lx-india">
          <div className="lx-wrap lx-india">
            <Arrive><h2 className="lx-h2" id="lx-india">Made for how Indian shops work.</h2></Arrive>
            <div className="lx-list">
              {INDIA.map(([b, s], i) => (
                <Arrive key={b} delay={i * 0.06}><b>{b}</b><span>{s}</span></Arrive>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="lx-sec" id="faq" aria-labelledby="lx-faq" style={{ paddingTop: 0 }}>
          <div className="lx-wrap" style={{ maxWidth: 860 }}>
            <h2 className="lx-h2" id="lx-faq" style={{ marginBottom: 32 }}>Questions shop owners ask first</h2>
            <div className="lx-faq">
              {FAQS.map((f, i) => {
                const open = openFaq === i;
                return (
                  <div key={f.q}>
                    <button type="button" aria-expanded={open} aria-controls={`lx-faq-${i}`} onClick={() => setOpenFaq(open ? null : i)}>
                      {f.q}<Plus size={20} aria-hidden="true" />
                    </button>
                    {open && <p id={`lx-faq-${i}`}>{f.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── Closing: kept exactly as it was ─────────────────────────────── */}
        <section style={{ padding: 'clamp(40px, 6vw, 72px) 0 clamp(56px, 8vw, 96px)' }}>
          <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '0 clamp(20px, 3vw, 40px)' }}>
            <div style={{
              position: 'relative', overflow: 'hidden',
              borderRadius: 'clamp(24px, 4vw, 40px)',
              padding: 'clamp(56px, 9vw, 116px) clamp(20px, 5vw, 64px)',
              textAlign: 'center',
              background: `
                radial-gradient(90% 120% at 15% 0%, color-mix(in srgb, var(--brand) 26%, transparent) 0%, transparent 58%),
                radial-gradient(80% 110% at 85% 100%, color-mix(in srgb, var(--brand) 18%, transparent) 0%, transparent 55%),
                var(--bg-card)`,
              border: '1px solid var(--border-light)'
            }}>
              {DRIFTERS.map((d, i) => (
                <span key={i} aria-hidden="true" className="lp-drift" style={{
                  position: 'absolute', left: d.left, top: d.top,
                  fontSize: `clamp(${d.min}px, ${d.vw}vw, ${d.max}px)`,
                  transform: `rotate(${d.rot}deg)`,
                  filter: 'drop-shadow(0 10px 18px rgba(0,0,0,0.22))',
                  animationDelay: `${i * 0.45}s`,
                  userSelect: 'none', pointerEvents: 'none', lineHeight: 1
                }}>{d.icon}</span>
              ))}

              <div style={{ position: 'relative', zIndex: 1 }}>
                <div style={{
                  width: '68px', height: '68px', margin: '0 auto 26px',
                  borderRadius: '18px', background: 'var(--bg-dark)',
                  border: '1px solid var(--border-light)',
                  boxShadow: '0 14px 30px -8px rgba(0,0,0,0.35)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <img src="/scaleezy-logo.png" alt="" className="logo-on-light" style={{ width: '44px', objectFit: 'contain' }} />
                  <img src="/scaleezy-logo-dark.png" alt="" className="logo-on-dark" style={{ width: '44px', objectFit: 'contain' }} />
                </div>

                <p style={{ fontSize: '12px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--brand-ink)', fontWeight: 700, margin: '0 0 16px' }}>
                  Try Scaleezy
                </p>
                <h2 style={{
                  fontSize: 'clamp(26px, 4.4vw, 46px)', fontWeight: 500, lineHeight: 1.14,
                  letterSpacing: '-0.02em', color: 'var(--text-primary)', margin: '0 auto', maxWidth: '20ch'
                }}>
                  Ready to know exactly what you are holding?
                </h2>
                <p style={{ fontSize: 'clamp(15px, 1.9vw, 17px)', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: '46ch', margin: '20px auto 0' }}>
                  Add your products, enter what is on the shelves, and the rest follows. No card,
                  and nothing to install.
                </p>
                <Link to="/signup" style={{
                  display: 'inline-flex', alignItems: 'center', gap: '9px', marginTop: '34px',
                  padding: '15px 34px', borderRadius: '999px', fontSize: '16px', fontWeight: 700,
                  background: 'var(--brand-solid)', color: 'var(--brand-on-solid)', textDecoration: 'none',
                  boxShadow: '0 14px 30px -10px color-mix(in srgb, var(--brand-solid) 60%, transparent)'
                }}>
                  Get started <ArrowRight size={17} />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer: the products by name, and only links that go somewhere. */}
      <footer className="lx-foot">
        <div className="lx-wrap">
          <div className="lx-foot-grid">
            <div>
              <p className="lx-foot-mark">scale<span>ezy</span></p>
              <p className="lx-foot-say">Stock, the billing counter, your own online store and WhatsApp, for saree shops and clothing boutiques.</p>
              <Link to="/signup" className="lx-btn">Start free <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <div>
              <h3>Products</h3>
              <ul>{['ScaleEzy Inventory', 'ScaleEzy POS', 'ScaleEzy Store', 'ScaleEzy CRM', 'ScaleEzy Logistics'].map(n => <li key={n}>{n}</li>)}</ul>
            </div>
            <div>
              <h3>Get going</h3>
              <ul>
                <li><Link to="/signup">Create your shop</Link></li>
                <li><Link to="/login">Log in</Link></li>
                <li><Link to="/help">Help, in 5 languages</Link></li>
              </ul>
            </div>
            <div>
              <h3>Talk to us</h3>
              <ul><li><a href="mailto:inventory.scaleezy@gmail.com">inventory.scaleezy@gmail.com</a></li></ul>
            </div>
          </div>
          <div className="lx-foot-end">
            <span>© {new Date().getFullYear()} ScaleEzy</span>
            <span>Made for Indian shops.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
