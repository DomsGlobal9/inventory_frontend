import React, { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';
import { useHelpLang, chrome } from '../../help/popupLang';
import { usePopupWords, PopupBlocks } from '../../help/popups';
import { PopupLangs, useInk, usePop, centreOf } from '../common/HowItWorks';
import { BOX_KIT } from './GstHelp';

/**
 * "How it works" beside "This is a service (no stock)" (30 Nov 2026, owner: "this is a service, not stock -- also add
 * how it works"). What the tick changes, in plain words, matching what the app does: no stock is counted
 * (inventoryMutationService skips it, stock-in/out refuse it, Inventory does not list it); it sells at the till and in
 * the online shop and is never "sold out"; it is not sent to Shopify; photos and the product stay if it is unticked.
 * The words are in help/popups (`service`), in every language (16 Dec 2026).
 */
export default function ServiceHelp() {
  const [from, setFrom] = useState(null);   // where it was opened from; null = closed
  return (
    <>
      <button type="button" data-service-help onClick={(e) => setFrom(centreOf(e.currentTarget))}
        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'transparent', border: '1px solid var(--border-light)', color: 'var(--text-primary)', padding: '4px 10px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer', minHeight: '30px' }}>
        <HelpCircle size={14} aria-hidden="true" /> How it works
      </button>
      {from && <ServiceHelpDialog from={from} onClose={() => setFrom(null)} />}
    </>
  );
}

function ServiceHelpDialog({ from, onClose }) {
  const titleId = useId();
  const ref = useDialog(true, { onClose: () => pop.close() });   // Escape plays the way out too
  const pop = usePop(ref, from, onClose);
  const [lang, setLang] = useHelpLang();
  const T = usePopupWords('service', lang);
  const ink = useInk(lang);
  return createPortal(
    <div className={pop.scrimClass} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
      onClick={(e) => { if (e.target === e.currentTarget) pop.close(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-service-help-dialog lang={lang} className={pop.boxClass}
        style={{ background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border-light)', width: '100%', maxWidth: '540px', maxHeight: 'calc(100vh - 32px)', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-modal)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border-light)' }}>
          <h2 key={ink.key} className={ink.className} id={titleId} style={{ margin: 0, fontSize: '17px' }}><span style={{ display: 'block' }}>{T.title}</span></h2>
          <button type="button" aria-label={chrome(lang, 'close')} onClick={pop.close} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: '6px', display: 'flex' }}><X size={18} /></button>
        </div>
        <PopupLangs lang={lang} setLang={setLang} />
        <div style={{ padding: '4px 20px 20px', overflowY: 'auto' }}>
          <div key={ink.key} className={ink.className}>
            <PopupBlocks blocks={T.blocks} kit={BOX_KIT} />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
