import React, { useEffect, useState } from 'react';
import en from './en';

/**
 * The pop-ups with their own layout, in the chosen language (see en.js for the shape).
 *
 *   const T = usePopupWords('gst', lang)    -> { title, summary, blocks, words } in that language, else English
 *   <PopupBlocks blocks={T.blocks} flags={{ saree: true }} slots={{ calc: <Calc /> }} kit={kit} />
 *
 * `kit` draws the blocks: { H, P, Row, Note }; the "How it works" pop-up has its own (HowItWorks.H / .P / .Row), the GST
 * and service pop-ups theirs. Translations are loaded only when their language is chosen.
 */
const loaders = import.meta.glob('./i18n/*.js', { import: 'default' });
const cache = new Map();
function load(lang) {
  const key = `./i18n/${lang}.js`;
  if (!loaders[key]) return Promise.resolve(null);
  if (!cache.has(lang)) cache.set(lang, loaders[key]().catch(() => null));
  return cache.get(lang);
}

const kind = (b) => (b.h != null ? 'h' : b.p != null ? 'p' : b.r ? 'r' : b.note != null ? 'note' : b.slot ? `slot:${b.slot}` : '?');
const filled = (b) => {
  const k = kind(b);
  if (k === 'h') return !!String(b.h).trim();
  if (k === 'p') return !!String(b.p).trim();
  if (k === 'r') return Array.isArray(b.r) && b.r.length === 2 && b.r.every(x => String(x ?? '').trim());
  if (k === 'note') return !!String(b.note).trim();
  return k.startsWith('slot:');
};
/** A translation is used only when it is whole: the same blocks as the English, one for one, nothing blank. */
export function sameShape(blocks, enBlocks) {
  return Array.isArray(blocks) && blocks.length === enBlocks.length
    && blocks.every((b, i) => b && kind(b) === kind(enBlocks[i]) && (b.if ?? null) === (enBlocks[i].if ?? null) && filled(b));
}
export function wordsIn(tr, id) {
  const base = en[id];
  const t = tr?.[id];
  if (!base || !t) return base ?? null;
  return {
    ...base,
    title: t.title || base.title,
    summary: base.summary ? (t.summary || base.summary) : undefined,
    blocks: sameShape(t.blocks, base.blocks) ? t.blocks : base.blocks,
    words: base.words ? Object.fromEntries(Object.keys(base.words).map(k => [k, t.words?.[k] || base.words[k]])) : undefined
  };
}

/** One pop-up's words in this language (English until the translation has loaded, and if there is none). */
export function usePopupWords(id, lang) {
  const [tr, setTr] = useState(null);
  useEffect(() => {
    let alive = true;
    if (lang === 'en' || !en[id]) { setTr(null); return undefined; }
    load(lang).then(t => { if (alive) setTr(t); });
    return () => { alive = false; };
  }, [lang, id]);
  return wordsIn(lang === 'en' ? null : tr, id);
}

/** "a **b** c" -> ['a ', <b>b</b>, ' c']. */
export function rich(text) {
  return String(text).split(/\*\*(.+?)\*\*/g).map((s, i) => (i % 2 ? <b key={i}>{s}</b> : s));
}
/** Fills {name} in a sentence. */
export const fill = (text, values) => String(text).replace(/\{(\w+)\}/g, (m, k) => (values[k] ?? m));

const shows = (b, flags) => {
  if (!b.if) return true;
  const not = b.if.startsWith('!');
  const on = !!flags?.[not ? b.if.slice(1) : b.if];
  return not ? !on : on;
};

export function PopupBlocks({ blocks, flags, slots, kit }) {
  const { H, P, Row, Note = P } = kit;
  const list = blocks.filter(b => shows(b, flags));
  return list.map((b, i) => {
    const k = kind(b);
    if (k === 'h') return <H key={i}>{rich(b.h)}</H>;
    if (k === 'p') return <P key={i}>{rich(b.p)}</P>;
    if (k === 'note') return <Note key={i}>{rich(b.note)}</Note>;
    if (k === 'r') return <Row key={i} k={rich(b.r[0])} v={rich(b.r[1])} last={!list[i + 1]?.r} />;
    if (k.startsWith('slot:')) return <React.Fragment key={i}>{slots?.[b.slot] ?? null}</React.Fragment>;
    return null;
  });
}
