import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Clock, Loader2, Send, X } from 'lucide-react';
import TimeField from '../common/TimeField';
import { typedPhone } from '../../utils/phone';
import { useDialog } from '../../hooks/useDialog';
import { useWhatsAppOverview, useSaveDayBookWhatsApp, useSendDayBookNow } from '../../hooks/useWhatsApp';

/**
 * The nightly Day Book on WhatsApp, set where it is read (owner, 18 Dec 2026: "move the Day Book number from the
 * WhatsApp page to here"). A button beside PDF and Send says what is set ("Every night at 22:00 · ••••2338"); it opens
 * the choice: on or off, the time, the owner's number, and "Send me today's now". Only the owner sees it -- it is the
 * owner's number and the shop's profit (the server refuses anyone else). It goes from ScaleEzy's own number.
 *
 * `open` / `onOpenChange` let the page open it from elsewhere (Send on WhatsApp's "Save your number").
 */
const twelve = (t) => {
  const [h, m] = String(t || '22:00').split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

export default function NightlyDayBook({ open: openFromPage = false, onOpenChange }) {
  const { data } = useWhatsAppOverview();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (openFromPage) setOpen(true); }, [openFromPage]);
  const close = () => { setOpen(false); onOpenChange?.(false); };
  if (!data?.isOwner || !data.dayBook) return null;
  const d = data.dayBook;
  const last4 = (d.to || '').replace(/\D/g, '').slice(-4);
  return (
    <>
      <button type="button" className="btn-secondary nd-chip" onClick={() => setOpen(true)} aria-haspopup="dialog"
        title="Get the Day Book on WhatsApp every night">
        <Clock size={15} />
        {d.enabled && d.to ? <>Every night at {twelve(d.time)}<span className="nd-to"> · ••••{last4}</span></> : 'Every night on WhatsApp'}
      </button>
      {open ? <NightlyDialog dayBook={d} onClose={close} /> : null}
    </>
  );
}

function NightlyDialog({ dayBook, onClose }) {
  const save = useSaveDayBookWhatsApp();
  const sendNow = useSendDayBookNow();
  const [enabled, setEnabled] = useState(dayBook.enabled || !dayBook.to);
  const [time, setTime] = useState(dayBook.time || '22:00');
  const [to, setTo] = useState(dayBook.to || '');
  const busy = save.isPending || sendNow.isPending;
  const ref = useDialog(true, { onClose, canClose: !busy, initialFocus: dayBook.to ? '[data-nd-save]' : '#nd-to' });
  const dirty = enabled !== dayBook.enabled || time !== dayBook.time || (to || '') !== (dayBook.to || '');

  const onSave = async (e) => {
    e.preventDefault();
    try {
      const saved = await save.mutateAsync({ enabled, time, to });
      toast.success(saved.enabled ? `The Day Book will come on WhatsApp every night at ${twelve(saved.time)}.` : 'The nightly Day Book is off.');
      onClose();
    } catch (err) {
      toast.error(err?.message || 'It could not be saved. Please try again.');
    }
  };
  const onSendNow = async () => {
    try {
      const r = await sendNow.mutateAsync({ nonce: crypto.randomUUID() });
      toast.success(`Today's Day Book so far is on its way to ${r.to}.`);
    } catch (err) {
      toast.error(err?.message || 'It could not be sent. Please try again.');
    }
  };

  return createPortal(
    <div className="nd-veil" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <motion.form ref={ref} role="dialog" aria-modal="true" aria-labelledby="nd-title" tabIndex={-1} className="nd-box" onSubmit={onSave} noValidate
        initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.2 }}>
        <div className="nd-head">
          <span className="nd-icon"><Clock size={20} /></span>
          <h2 id="nd-title">The Day Book, every night</h2>
          <button type="button" className="btn-icon" aria-label="Close" disabled={busy} onClick={onClose}><X size={20} /></button>
        </div>
        <div className="nd-body">
          <p className="nd-note">The day's sales, money and stock come to you as a PDF on WhatsApp, from ScaleEzy's own number. Only you see this.</p>
          <button type="button" role="switch" aria-checked={enabled} className={`nd-switch${enabled ? ' on' : ''}`} onClick={() => setEnabled(v => !v)}>
            <span className="nd-track"><span className="nd-knob" /></span>
            <span>{enabled ? 'On: send it every night' : 'Off: do not send it'}</span>
          </button>
          <div className="nd-fields">
            <div className="nd-time">
              <label htmlFor="nd-time" className="input-label">Time</label>
              <TimeField id="nd-time" aria-label="Time" value={time} onChange={setTime} />
            </div>
            <div className="nd-num">
              <label htmlFor="nd-to" className="input-label">Your WhatsApp number</label>
              <input id="nd-to" className="input-field" inputMode="tel" autoComplete="tel" placeholder="98480 22338"
                value={to} onChange={e => setTo(typedPhone(e.target.value))} />
            </div>
          </div>
        </div>
        <div className="nd-foot">
          <button type="button" className="btn-secondary" disabled={busy || !dayBook.to || dirty} onClick={onSendNow}
            title={!dayBook.to ? 'Save your number first' : dirty ? 'Save your changes first' : undefined}>
            {sendNow.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Send me today's now
          </button>
          <button type="submit" className="btn-primary" data-nd-save disabled={busy || !dirty}>
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
      </motion.form>
    </div>,
    document.body
  );
}
