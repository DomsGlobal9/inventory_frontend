import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Clock, Send } from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import './chat.css';

/** Where a conversation takes the whole screen. */
export const PHONE = '(max-width: 900px)';

const clock = (at) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const day = (at) => {
  const d = new Date(at), today = new Date(), yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) });
};

/**
 * One support conversation, the same for the shop and for the Platform Console (24 Dec 2026).
 *
 * On a computer it is a box in the page and the page says what it is about. On a phone it is the whole screen, with
 * the subject and the way back in one line: headings and links used to take almost half of it.
 *
 * `mySide` is the authorType shown on the right; `me` is the signed-in person's name, which is not repeated over
 * their own messages. `draft` and `setDraft` belong to the caller, so a message that could not be sent can come back.
 */
export default function Chat({ console: isConsole = false, title, under, state, about, messages, mySide, me, nameOf = m => m.authorName, draft, setDraft, onSend, closed, placeholder, onBack }) {
  const phone = useMediaQuery(PHONE);
  const list = useRef(null);
  const shell = useRef(null);
  // Follow the conversation down as it grows, but only when the reader is already at the bottom: somebody who has
  // scrolled up to re-read is not pulled back down by a new message.
  const atBottom = useRef(true);
  const toBottom = () => { if (list.current && atBottom.current) list.current.scrollTop = list.current.scrollHeight; };
  useEffect(() => {
    const raf = requestAnimationFrame(toBottom); // after paint: before it, scrollHeight lacks the message just added
    return () => cancelAnimationFrame(raf);
  }, [messages.length, phone]);

  // A phone's keyboard covers the page instead of making it shorter, so the screen takes the height that is left.
  const [typing, setTyping] = useState(false);
  useLayoutEffect(() => {
    const view = window.visualViewport;
    if (!phone || !view) return undefined;
    const fit = () => {
      if (!shell.current) return;
      shell.current.style.height = `${view.height}px`;
      shell.current.style.top = `${view.offsetTop}px`;
      setTyping(window.innerHeight - view.height > 120);
      toBottom();
    };
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    return () => { view.removeEventListener('resize', fit); view.removeEventListener('scroll', fit); };
  }, [phone]);

  const submit = (e) => {
    e.preventDefault();
    if (!draft.trim()) return;
    atBottom.current = true; // your own message is always brought into view
    onSend(draft.trim());
    setDraft('');
  };

  const body = <>
    <div className="sc-list" ref={list} tabIndex={0} role="log" aria-label="Messages" onScroll={() => { const el = list.current; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
      {phone && about && <p className="sc-about">{about}</p>}
      {messages.map((m, i) => {
        const before = messages[i - 1];
        const newDay = !before || day(before.createdAt) !== day(m.createdAt);
        const first = newDay || before.authorType !== m.authorType || before.authorName !== m.authorName;
        const mine = m.authorType === mySide;
        return (
          <React.Fragment key={m.id}>
            {newDay && <div className="sc-day">{day(m.createdAt)}</div>}
            {first && !(mine && m.authorName === me) && <div className="sc-name" style={mine ? { alignSelf: 'flex-end' } : undefined}>{nameOf(m)}</div>}
            <div className={`sc-msg${mine ? ' me' : ''}${first ? ' first' : ''}`}><span>{m.body}</span><time dateTime={m.createdAt}>{m.pending ? <Clock size={11} role="img" aria-label="Sending" /> : clock(m.createdAt)}</time></div>
          </React.Fragment>
        );
      })}
    </div>
    {closed ? <p className="sc-closed">{closed}</p> : (
      <form className="sc-write" onSubmit={submit}>
        <input type="text" className="input-field" value={draft} onChange={e => setDraft(e.target.value)} placeholder={placeholder} aria-label={placeholder} enterKeyHint="send" autoComplete="off" />
        {/* The box keeps the cursor, so a phone's keyboard stays open for the next message. */}
        <button type="submit" aria-label="Send" disabled={!draft.trim()} onMouseDown={e => e.preventDefault()}><Send size={18} /></button>
      </form>
    )}
  </>;

  if (!phone) return <div className={`sc sc-box${isConsole ? ' console' : ''}`}>{body}</div>;
  return createPortal(
    <div ref={shell} className={`sc sc-full${isConsole ? ' console' : ''}${typing ? ' typing' : ''}`} role="dialog" aria-modal="true" data-no-sheet aria-label={title} onKeyDown={e => { if (e.key === 'Escape') onBack(); }}>
      <header className="sc-top">
        <button type="button" onClick={onBack} aria-label="Back to tickets"><ArrowLeft size={21} /></button>
        <div><h2>{title}</h2><small>{under}</small></div>
        <div className="sc-state">{state}</div>
      </header>
      {body}
    </div>, document.body);
}
