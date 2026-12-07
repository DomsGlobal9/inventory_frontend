import React, { useEffect, useRef, useState } from 'react';
import { motion, useAnimate, useReducedMotion } from 'framer-motion';
import { Phone, STORY } from './pictures';

/**
 * One phone that stays on screen while the page scrolls, and turns to each new screen (7 Dec 2026, owner: "mobile
 * things need to change to another phone like rotating with new screen, be creative").
 *
 *  - The section is tall; the stage inside it is sticky, so scrolling through it is what moves the story on.
 *  - Each step the phone turns edge-on, the screen is swapped while nobody can see it, and it turns back to face you.
 *  - For the Day Book it lies on its side: a wide report is what a phone turned sideways is for.
 *  - The step buttons jump straight to a step. Less motion asked for: the screen just changes.
 *
 * The page scrolls inside its own box (.lx, see LandingPage), not the window: progress is read from that box.
 */
const EDGE = 90;

export default function PhoneStory({ scrollerRef }) {
  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const phoneRef = useRef(null);
  const [target, setTarget] = useState(0);
  const [shown, setShown] = useState(0);
  const [turnRef, animate] = useAnimate();
  const still = useReducedMotion();
  const [landScale, setLandScale] = useState(1);

  // Which step the scroll is on.
  useEffect(() => {
    const box = scrollerRef.current, sec = sectionRef.current;
    if (!box || !sec) return undefined;
    const onScroll = () => {
      const r = sec.getBoundingClientRect();
      const run = r.height - box.clientHeight;
      if (run <= 0) return;
      const p = Math.min(0.9999, Math.max(0, -r.top / run));
      setTarget(Math.floor(p * STORY.length));
    };
    onScroll();
    box.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { box.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
  }, [scrollerRef]);

  // Turn the phone to it: edge-on, swap the screen, back to the front. A newer step cancels a turn half done.
  useEffect(() => {
    if (target === shown) return undefined;
    if (still || !turnRef.current) { setShown(target); return undefined; }
    let gone = false;
    const dir = target > shown ? 1 : -1;
    (async () => {
      await animate(turnRef.current, { rotateY: -EDGE * dir }, { duration: 0.2, ease: [0.7, 0, 0.84, 0] });
      if (gone) return;
      setShown(target);
      await animate(turnRef.current, { rotateY: EDGE * dir }, { duration: 0 });
      if (gone) return;
      await animate(turnRef.current, { rotateY: 0 }, { duration: 0.42, ease: [0.16, 1, 0.3, 1] });
    })();
    return () => { gone = true; };
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lying on its side it is as wide as it was tall: shrink it to fit the stage.
  const landscape = !!STORY[shown].landscape;
  useEffect(() => {
    const fit = () => {
      const w = stageRef.current?.clientWidth ?? 0, h = phoneRef.current?.offsetHeight ?? 1;
      setLandScale(Math.min(1, (w - 24) / h));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const jump = (i) => {
    const box = scrollerRef.current, sec = sectionRef.current;
    if (!box || !sec) return;
    const top = box.scrollTop + sec.getBoundingClientRect().top - box.getBoundingClientRect().top;
    const run = sec.offsetHeight - box.clientHeight;
    box.scrollTo({ top: top + ((i + 0.5) / STORY.length) * run, behavior: still ? 'auto' : 'smooth' });
  };

  const step = STORY[shown];
  const Screen = step.Screen;
  return (
    <section ref={sectionRef} className="lx-story" id="how" aria-labelledby="lx-story-title"
      style={{ height: `calc(${STORY.length} * 80vh + 100vh)` }}>
      <div className="lx-story-stage">
        <div className="lx-story-text">
          <motion.div key={step.key} initial={still ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>
            <p className="lx-story-kicker">{step.kicker}</p>
            <h2 className="lx-h2" id="lx-story-title" aria-live="polite">{step.title}</h2>
            <p>{step.text}</p>
          </motion.div>
          <div className="lx-steps" role="group" aria-label="Steps">
            {STORY.map((s, i) => (
              <button key={s.key} type="button" className={`lx-step ${i === shown ? 'on' : ''}`} aria-pressed={i === shown} onClick={() => jump(i)}>{s.step}</button>
            ))}
          </div>
        </div>
        <div className="lx-phone-stage" ref={stageRef} aria-hidden="true">
          <motion.div animate={{ rotate: landscape ? -90 : 0, scale: landscape ? landScale : 1 }}
            transition={still ? { duration: 0 } : { duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
            <div ref={turnRef} className="lx-turn">
              <Phone phoneRef={phoneRef}><Screen key={step.key} /></Phone>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
