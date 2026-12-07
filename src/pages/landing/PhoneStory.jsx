import React, { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from 'framer-motion';
import { Phone, STORY } from './pictures';

/**
 * One phone that turns round to each new screen (7 Dec 2026). The owner asked for both: "the mobile should
 * automatically rotate, roundly, smooth transition" and "while scrolling, why is it not rotating".
 *
 * So the turn has two sources, added together:
 *  - scrolling: the section is tall and its stage sticks, and the phone turns with the scroll, degree for degree,
 *    so it moves exactly as fast as the finger or the wheel;
 *  - by itself: once the scrolling stops it waits, then makes one smooth half turn to the next screen, round and
 *    round. Stopping half way through a turn, it settles round to the nearest screen, never left edge-on.
 *
 * A phone with two faces, like a coin: the face at the front shows this screen, the face behind shows the next one in
 * the direction of the turn, so a screen is never swapped where you can see it. For the Day Book the phone also lies
 * on its side, because a wide report is what a phone turned sideways is for.
 *
 * Held still while a pointer rests on it or a step is focused. Less motion asked for: no spin at all, the step words
 * just change the screen.
 */
const N = STORY.length;
const STAY_MS = 4200;      // how long a screen stays before it turns by itself
const TURN_S = 1.1;        // one half turn by itself
const QUIET_MS = 1600;     // how long after the last scroll before it moves by itself
const mod = (j) => ((j % N) + N) % N;
const EASE = [0.65, 0, 0.35, 1];

export default function PhoneStory({ scrollerRef }) {
  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const phoneRef = useRef(null);
  const still = useReducedMotion();
  const onScreen = useInView(stageRef, { amount: 0.5 });

  const scrollDeg = useMotionValue(0);
  const autoDeg = useMotionValue(0);
  const total = useTransform(() => scrollDeg.get() + autoDeg.get());
  // The turn, in real 3D (owner, 7 Dec 2026: "keep 3D only"). Each face turns on its own (the front to the angle, the
  // back to the angle + 180), each with its own perspective and its back hidden. No shared preserve-3d space: that
  // shared space is what let the browser slice a panel of the page through the phone mid-turn (the "green block").
  const faceA = useTransform(total, (v) => `perspective(1600px) rotateY(${v.toFixed(3)}deg)`);
  const faceB = useTransform(total, (v) => `perspective(1600px) rotateY(${(v + 180).toFixed(3)}deg)`);
  // light falling off the glass as it turns away
  const shadeA = useTransform(total, (v) => Math.max(0, 1 - Math.abs(Math.cos((v * Math.PI) / 180))) * 0.5);

  // Which screen faces you (k, counted in half turns, never wrapped) and which way the phone is going (dir).
  const [at, setAt] = useState({ k: 0, dir: 1 });
  useMotionValueEvent(total, 'change', (v) => {
    const x = v / 180, k = Math.round(x), dir = x - k >= 0 ? 1 : -1;
    setAt(a => (a.k === k && a.dir === dir ? a : { k, dir }));
  });

  const lastScroll = useRef(-1e9);
  const settle = useRef(null);
  const [held, setHeld] = useState(false);
  const [landScale, setLandScale] = useState(1);

  /** Turn so that half turn number k is at the front, by itself, smoothly. */
  const goTo = (k, duration = TURN_S) => {
    if (still) { autoDeg.set(k * 180 - scrollDeg.get()); return; }
    animate(autoDeg, k * 180 - scrollDeg.get(), { duration, ease: EASE });
  };

  // Scrolling turns it: across the section, one half turn per screen.
  useEffect(() => {
    const box = scrollerRef?.current, sec = sectionRef.current;
    if (!box || !sec || still) return undefined;
    const onScroll = () => {
      const r = sec.getBoundingClientRect();
      const run = r.height - box.clientHeight;
      if (run <= 0) return;
      const p = Math.min(1, Math.max(0, -r.top / run));
      const deg = p * (N - 1) * 180;
      if (Math.abs(deg - scrollDeg.get()) < 0.01) return;
      autoDeg.stop();
      scrollDeg.set(deg);
      lastScroll.current = performance.now();
      // Stopped scrolling half way through a turn: settle round to the nearest screen.
      clearTimeout(settle.current);
      settle.current = setTimeout(() => goTo(Math.round(total.get() / 180), 0.5), 140);
    };
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => { box.removeEventListener('scroll', onScroll); clearTimeout(settle.current); };
  }, [scrollerRef, still]); // eslint-disable-line react-hooks/exhaustive-deps

  // By itself: on screen, not held, not just scrolled.
  useEffect(() => {
    if (still || !onScreen || held) return undefined;
    const t = setInterval(() => {
      if (performance.now() - lastScroll.current < QUIET_MS) return;
      goTo(Math.round(total.get() / 180) + 1);
    }, STAY_MS);
    return () => clearInterval(t);
  }, [still, onScreen, held]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lying on its side it is as wide as it was tall: shrink it to fit the space it has, both ways. Measured again
  // whenever that space changes (a resize, a rotated tablet, a folding phone), never only once: once was how a
  // 900-wide screen got a sideways phone running over the words (owner, 7 Dec).
  const phoneStageRef = useRef(null);
  useEffect(() => {
    const stage = phoneStageRef.current, phone = phoneRef.current;
    if (!stage || !phone) return undefined;
    const fit = () => {
      const w = stage.clientWidth, h = stage.clientHeight || window.innerHeight;
      const pw = phone.offsetWidth || 1, ph = phone.offsetHeight || 1;
      setLandScale(Math.max(0.3, Math.min(1, (w - 16) / ph, (h - 16) / pw)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage); ro.observe(phone);
    return () => ro.disconnect();
  }, []);

  // The two faces: each shows the nearest half turn of its own parity, so the one behind is always the next screen in
  // the direction the phone is turning.
  const { k, dir } = at;
  const front = mod(k) % 2 === 0 ? 0 : 1;
  const nearest = (parity) => (((k % 2) + 2) % 2 === parity ? k : k + dir);
  const faces = [nearest(0), nearest(1)];
  const shown = mod(k);
  const step = STORY[shown];
  const landscape = !!step.landscape;

  const jump = (i) => {
    const ahead = mod(i - shown);
    goTo(k + ahead);
    lastScroll.current = -1e9;
  };

  return (
    <section ref={sectionRef} className="lx-story" id="how" aria-labelledby="lx-story-title"
      style={{ height: still ? 'auto' : `calc(100vh + ${N - 1} * 55vh)` }}>
      <div className="lx-story-stage" ref={stageRef}
        onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false); }}>
        <div className="lx-story-text">
          <motion.div key={step.key} initial={still ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
            <p className="lx-story-kicker">{step.kicker}</p>
            <h2 className="lx-h2" id="lx-story-title" aria-live="polite">{step.title}</h2>
            <p>{step.text}</p>
          </motion.div>
          <div className="lx-steps" role="group" aria-label="Steps">
            {STORY.map((s, i) => (
              <button key={i === shown ? `${s.key}-${k}` : s.key} type="button" aria-pressed={i === shown} onClick={() => jump(i)}
                className={`lx-step ${i === shown ? 'on' : ''} ${i === shown && !still && onScreen && !held ? 'is-running' : ''}`}
                style={{ '--stay': `${STAY_MS}ms` }}>
                {s.step}
              </button>
            ))}
          </div>
        </div>
        <div className="lx-phone-stage" aria-hidden="true" ref={phoneStageRef}>
          <div className="lx-spin" style={{
            transform: `rotate(${landscape ? -90 : 0}deg) scale(${landscape ? landScale : 1})`,
            transition: still ? 'none' : `transform ${TURN_S * 1000}ms cubic-bezier(.65, 0, .35, 1)`
          }}>
            <div className="lx-coin">
              {faces.map((j, f) => {
                const Screen = STORY[mod(j)].Screen;
                return (
                  <motion.div key={f} className={`lx-face ${f === front ? 'is-front' : ''}`} style={{ transform: f === 0 ? faceA : faceB }}>
                    <Phone phoneRef={f === 0 ? phoneRef : undefined}><Screen key={j} /></Phone>
                    <motion.span className="lx-coin-shade" style={{ opacity: shadeA }} />
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
