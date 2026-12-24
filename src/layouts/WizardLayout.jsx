import React, { useEffect, Suspense } from 'react';
import PageLoading from '../components/common/PageLoading';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { RotateCcw, X } from 'lucide-react';
import { useProduct } from '../context/ProductContext';
import PageHelp from '../components/common/PageHelp';

const STEPS = [
  { id: 'general', num: 1, label: 'Details' },
  { id: 'measurements', num: 2, label: 'Price and stock' },
  { id: 'upload', num: 3, label: 'Photos' }
];

export default function WizardLayout({ title, subtitle }) {
  const location = useLocation();
  const navigate = useNavigate();
  const currentStep = location.pathname.includes('upload') ? 3 :
                      location.pathname.includes('measurements') ? 2 : 1;

  /*
   * `|| {}` because this is a LAYOUT.
   *
   * A component that destructures straight off a context crashes the whole subtree the moment
   * the context is momentarily undefined -- which happens during a hot reload in development,
   * and would happen in production to anyone who ever rendered this outside the provider. A
   * blank wizard is a far worse outcome than a wizard with no restore banner for one frame.
   */
  const { restored, dismissRestored, resetProductData, rememberStep } = useProduct() || {};

  /*
   * Which step to come back to.
   *
   * Recorded here rather than in each step, so a step added later cannot forget to do it --
   * and read from the URL, which is the one thing that is already true about where they are.
   */
  const stepId = STEPS.find(s => s.num === currentStep)?.id ?? 'general';
  useEffect(() => { rememberStep?.(stepId); }, [stepId, rememberStep]);

  const startFresh = () => {
    resetProductData?.();
    navigate('/add/general');
  };

  return (
    <div className="mobile-no-scroll" style={{ display: 'flex', flexDirection: 'column', maxWidth: 'none', margin: '0 auto', width: '100%', flex: 1, overflow: 'hidden' }}>
      {/*
        The steps sit in one bar across the TOP (30 Nov 2026, owner: "that progress bar can move to top, then we get
        more space"). They used to take a 250px column on the left, which squeezed every step's form into the rest.
        On a phone it is the same bar, naming only the step you are on, with "How it works" on the same line. It scrolls away
        with the page (10 Dec 2026, owner: pinned, it floated over the photos).
      */}
      <style>{`
        .wizard-help-phone { display: none; }
        .wizard-top { display: flex; align-items: center; justify-content: space-between; gap: 24px; flex-wrap: wrap;
          padding: 4px 0 14px; border-bottom: 1px solid var(--border-light); flex-shrink: 0; }
        .wizard-steps { display: flex; align-items: center; gap: 10px; margin: 0; padding: 0; list-style: none; }
        .wizard-step { display: inline-flex; align-items: center; gap: 8px; background: none; border: 0; padding: 4px 2px;
          font: inherit; color: var(--text-secondary); white-space: nowrap; }
        .wizard-step[data-clickable="true"] { cursor: pointer; }
        .wizard-step[data-clickable="false"] { cursor: default; opacity: .55; }
        .wizard-step:focus-visible { outline: 2px solid var(--accent-primary); outline-offset: 3px; border-radius: 6px; }
        .wizard-step-dot { width: 28px; height: 28px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
          font-size: 12px; font-weight: 600; flex-shrink: 0; border: 2px solid var(--border-light); background: var(--bg-card); color: var(--text-secondary); }
        .wizard-step[data-state="done"] .wizard-step-dot, .wizard-step[data-state="now"] .wizard-step-dot {
          background: var(--text-primary); border-color: var(--text-primary); color: var(--bg-dark); }
        .wizard-step[data-state="now"], .wizard-step[data-state="done"] { color: var(--text-primary); }
        .wizard-step[data-state="now"] .wizard-step-label { font-weight: 600; }
        .wizard-step-label { font-size: 14px; }
        .wizard-step-line { width: 36px; height: 2px; background: var(--border-light); flex-shrink: 0; }
        .wizard-step-line[data-done="true"] { background: var(--text-primary); }
        @media (max-width: 768px) {
          .wizard-top { flex-wrap: nowrap; gap: 10px; padding: 0 0 12px; }
          .wizard-steps { min-width: 0; }
          .wizard-help-phone { flex-shrink: 0; }
          .wizard-header-title { display: none; }
          .wizard-help-phone { display: inline-flex !important; order: 2; }
          .wizard-step:not([data-state="now"]) .wizard-step-label { display: none; }
          .wizard-step-line { width: 16px; height: 1px; }
          .wizard-content { padding: 16px 0 0 !important; }
        }
        /* A tablet has room for all three names. */
        @media (min-width: 600px) and (max-width: 768px) { .wizard-step .wizard-step-label { display: inline !important; } }
      `}</style>
      <div className="wizard-top">
        <header className="wizard-header-title" style={{ minWidth: 0 }}>
          {/* "How it works" level with the title on a computer; phones hide this header, so they get the copy below. */}
          <div className="page-title-row">
            <h1 style={{ fontSize: '20px', margin: 0 }}>{title}</h1>
            <PageHelp id="add-product" />
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '2px 0 0' }}>{subtitle}</p>
        </header>
        <span className="wizard-help-phone"><PageHelp id="add-product" /></span>
        <ol className="wizard-steps" aria-label="Steps">
          {STEPS.map((step, idx) => {
            const isActive = step.num === currentStep;
            const isPast = step.num < currentStep;
            const isClickable = isPast || isActive;
            return (
              <li key={step.id} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button type="button" className="wizard-step" data-state={isActive ? 'now' : isPast ? 'done' : 'later'}
                  data-clickable={isClickable ? 'true' : 'false'} aria-current={isActive ? 'step' : undefined} disabled={!isClickable}
                  onClick={() => isClickable && navigate(`/add/${step.id}`)}>
                  <span className="wizard-step-dot" aria-hidden="true">{isPast ? '✓' : step.num}</span>
                  <span className="wizard-step-label">{step.label}</span>
                </button>
                {idx < STEPS.length - 1 && <span className="wizard-step-line" data-done={isPast ? 'true' : 'false'} aria-hidden="true" />}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Right Content Area */}
      <div className="wizard-content mobile-no-scroll" style={{ 
        flex: 1, 
        display: 'flex', 
        flexDirection: 'column', 
        minHeight: 0, 
        overflowY: 'auto', 
        paddingRight: '8px', 
        paddingBottom: '32px', 
        paddingTop: '16px' 
      }}>
        {/*
          Said out loud, and undoable.

          Work coming back on its own is only reassuring if the person is told it happened --
          otherwise a half-filled form they do not remember filling reads as the app having
          muddled two products together. "Start fresh" is next to it because the other half of
          trusting it is being able to throw it away in one press.
        */}
        {restored && (
          <div role="status" style={{
            display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
            padding: '10px 14px', marginBottom: '16px', borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.10)', border: '1px solid rgba(16, 185, 129, 0.28)',
            color: 'var(--text-primary)', fontSize: '13px'
          }}>
            <RotateCcw size={15} style={{ color: 'var(--accent-success)', flexShrink: 0 }} />
            <span style={{ minWidth: 0 }}>
              Picked up where you left off. Everything you had entered is still here.
            </span>
            <span style={{ display: 'flex', gap: '8px', marginLeft: 'auto' }}>
              <button type="button" className="btn-secondary" onClick={startFresh}
                style={{ padding: '5px 12px', fontSize: '12px' }}>
                Start fresh
              </button>
              <button type="button" onClick={dismissRestored} aria-label="Hide this message"
                style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
                <X size={15} />
              </button>
            </span>
          </div>
        )}
        <Suspense fallback={<PageLoading />}><Outlet /></Suspense>
      </div>
    </div>
  );
}
