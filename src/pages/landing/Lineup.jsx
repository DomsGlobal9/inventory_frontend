import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { Phone, DashboardScreen, CounterScreen, StoreScreen, CrmScreen, LogisticsScreen } from './pictures';

/**
 * The products, by name (7 Dec 2026, owner: "we have online ecommerce like Shopify, name ours like that, highlight
 * the major things"). The online store is ScaleEzy Store (the owner's choice); the rest keep the names the app
 * already uses.
 *
 * A list, not a grid of cards: big names on the left, the chosen one's own screen on a phone on the right. It moves
 * on by itself while it is on screen (the line under the chosen name fills up to show when), and a click or Enter
 * chooses one. Held while a pointer rests on it or a name is focused; never moves by itself for less motion.
 */
const PRODUCTS = [
  { key: 'inventory', name: 'ScaleEzy Inventory', line: 'Every piece counted, costed and on its rack, across every branch.', Screen: DashboardScreen },
  { key: 'pos', name: 'ScaleEzy POS', line: 'The billing counter: UPI, points, store credit, returns and exchanges.', Screen: CounterScreen },
  { key: 'store', name: 'ScaleEzy Store', line: 'Your own online store, like Shopify, selling from the same stock, with try-on and a link for every reel.', Screen: StoreScreen },
  { key: 'crm', name: 'ScaleEzy CRM', line: 'Every customer in one place: what they bought, their points, and offers on WhatsApp.', Screen: CrmScreen },
  { key: 'logistics', name: 'ScaleEzy Logistics', line: 'Online orders packed, labelled and sent, without a spreadsheet.', Screen: LogisticsScreen }
];
const STAY_MS = 4800;

export default function Lineup() {
  const ref = useRef(null);
  const still = useReducedMotion();
  const onScreen = useInView(ref, { amount: 0.4 });
  const [on, setOn] = useState(0);
  const [held, setHeld] = useState(false);
  const running = !still && onScreen && !held;

  useEffect(() => {
    if (!running) return undefined;
    const t = setTimeout(() => setOn(i => (i + 1) % PRODUCTS.length), STAY_MS);
    return () => clearTimeout(t);
  }, [running, on]);

  const P = PRODUCTS[on];
  return (
    <section className="lx-sec lx-lineup" aria-labelledby="lx-lineup" ref={ref}>
      <div className="lx-wrap">
        <div className="lx-lineup-head">
          <h2 className="lx-h2" id="lx-lineup">One platform. Every part of your shop.</h2>
          <p className="lx-lead">Five products that share one stock and one list of customers. Start with one, add the rest when you need them.</p>
        </div>
        <div className="lx-lineup-grid" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false); }}>
          <div className="lx-names" role="group" aria-label="ScaleEzy products">
            {PRODUCTS.map((p, i) => (
              <button key={i === on ? `${p.key}-${on}` : p.key} type="button" aria-pressed={i === on}
                className={`lx-name ${i === on ? 'on' : ''} ${i === on && running ? 'is-running' : ''}`} style={{ '--stay': `${STAY_MS}ms` }}
                onClick={() => setOn(i)}>
                <span className="lx-name-title">{p.name}</span>
                <span className="lx-name-line">{p.line}</span>
              </button>
            ))}
          </div>
          <div className="lx-lineup-phone" aria-hidden="true">
            <Phone>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={P.key} style={{ position: 'absolute', inset: 0 }}
                  initial={still ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>
                  <P.Screen />
                </motion.div>
              </AnimatePresence>
            </Phone>
          </div>
        </div>
      </div>
    </section>
  );
}
