import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, RefreshCw, X, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../../lib/api';
import { useUpdateProduct } from '../../hooks/useProducts';
import HowItWorks from '../common/HowItWorks';

/**
 * "On Google (optional)" at the very bottom of a product's Overview (PLAN-seo.md part 2, 30 Nov 2026; owner: "this is
 * mostly unwanted, so keep it somewhere unnoticeable"). Folded to one quiet row. Opened: how the product looks on
 * Google now, and -- only if the owner wants -- their own title, description and search words. Nothing typed means
 * the words are made from the details and keep themselves up to date (backend services/online-shop/seo.ts).
 */
const MAX_TITLE = 70, MAX_DESC = 160, MAX_WORDS = 10;

export default function GoogleBox({ productId, canEdit }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const update = useUpdateProduct();
  const { data, isLoading } = useQuery({
    queryKey: ['product-google', productId],
    queryFn: async () => (await api.get(`/products/${productId}/google`)).data,
    enabled: !!productId
  });
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [words, setWords] = useState([]);
  const [word, setWord] = useState('');
  useEffect(() => {
    if (!data) return;
    setTitle(data.own.title ?? ''); setDesc(data.own.description ?? ''); setWords(data.own.searchWords ?? []);
  }, [data]);

  const changed = !!data && (title.trim() !== (data.own.title ?? '') || desc.trim() !== (data.own.description ?? '') || JSON.stringify(words) !== JSON.stringify(data.own.searchWords ?? []));
  const shownTitle = title.trim() || data?.auto.title || '';
  const shownDesc = desc.trim() || (data?.own.description ? data?.auto.description : data?.description) || '';
  const priceLine = useMemo(() => {
    if (!data) return '';
    const p = data.price != null ? `₹${Math.round(data.price).toLocaleString('en-IN')}${data.perMetre ? ' a metre' : ''}` : '';
    return [p, data.inStock === false ? 'Out of stock' : data.inStock ? 'In stock' : ''].filter(Boolean).join(' · ');
  }, [data]);

  const save = async (patch, done) => {
    try {
      await update.mutateAsync({ id: productId, data: patch });
      await qc.invalidateQueries({ queryKey: ['product-google', productId] });
      toast.success(done);
    } catch { /* useUpdateProduct shows the reason */ }
  };
  const addWord = () => {
    const w = word.trim().replace(/\s+/g, ' ');
    if (w.length < 2) return;
    if (words.length >= MAX_WORDS) { toast.error(`Up to ${MAX_WORDS} search words.`); return; }
    if (!words.some(x => x.toLowerCase() === w.toLowerCase())) setWords([...words, w.slice(0, 40)]);
    setWord('');
  };

  const status = isLoading ? '' : data?.ready ? 'Ready' : data ? `${data.warnings.length} to check` : '';
  return (
    <section className="gbox" data-google-box data-open={open ? 'true' : 'false'}>
      <button type="button" className="gbox-row" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <span className="gbox-row-text">
          <span className="gbox-name">On Google <span className="gbox-muted">(optional)</span></span>
          <span className="gbox-sub">{data ? shownTitle : 'How this product looks on Google'}</span>
        </span>
        {status && <span className={`gbox-pill ${data?.ready ? 'ok' : 'warn'}`}>{status}</span>}
        <ChevronDown size={18} aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease-out', flexShrink: 0 }} />
      </button>
      {open && data && (
        <div className="gbox-body">
          <div className="gbox-tools">
            <HowItWorks title="Your product on Google" id="google">
              <HowItWorks.P>Google shows your product with a <b>title</b> (the blue link), a <b>description</b> (the lines under it), and the price and stock.</HowItWorks.P>
              <HowItWorks.P>You do not have to do anything: both are made from the product's details (dress type, fabric, work, colour, occasion, price) and stay up to date by themselves.</HowItWorks.P>
              <HowItWorks.P>Type your own only if you want different words. <b>Search words</b> are what people type in Google, like "pattu saree" or "bridal saree Hyderabad".</HowItWorks.P>
              <HowItWorks.P><b>Fill it for me</b> takes your own words away and goes back to the ones made from the details.</HowItWorks.P>
            </HowItWorks>
            {canEdit && (data.own.title || data.own.description || (data.own.searchWords ?? []).length > 0) && (
              <button type="button" className="gbox-btn" disabled={update.isPending}
                onClick={() => save({ seoTitle: null, seoDescription: null, searchWords: [] }, 'Back to the words made from the details.')}>
                <RefreshCw size={14} aria-hidden="true" /> Fill it for me
              </button>
            )}
          </div>

          <p className="gbox-label">How it looks on Google</p>
          <div className="gbox-serp" data-google-preview>
            <div className="gbox-url">{data.address ? data.address.replace(/^https?:\/\//, '').split('/').join(' › ') : 'Not on Google yet'}</div>
            <div className="gbox-title">{shownTitle}</div>
            <div className="gbox-desc">{shownDesc}</div>
            {priceLine && <div className="gbox-price">{priceLine}</div>}
          </div>

          {data.warnings.length > 0 && (
            <ul className="gbox-warn">{data.warnings.map(w => <li key={w}><AlertTriangle size={14} aria-hidden="true" /> {w}</li>)}</ul>
          )}

          {canEdit && (
            <div className="gbox-fields">
              <label className="gbox-field">
                <span className="gbox-field-head"><span>Title</span><span className="gbox-muted">{shownTitle.length} / {MAX_TITLE}</span></span>
                <input className="input-field" value={title} maxLength={MAX_TITLE} placeholder="Made from the details. Type to use your own." onChange={e => setTitle(e.target.value)} />
              </label>
              <label className="gbox-field">
                <span className="gbox-field-head"><span>Description</span><span className="gbox-muted">{shownDesc.length} / {MAX_DESC}</span></span>
                <textarea className="input-field" rows={3} value={desc} maxLength={MAX_DESC} placeholder="Made from the details. Type to use your own." onChange={e => setDesc(e.target.value)} />
              </label>
              <div className="gbox-field">
                <span className="gbox-field-head"><span>Search words <span className="gbox-muted">what people type</span></span><span className="gbox-muted">{words.length} / {MAX_WORDS}</span></span>
                <div className="gbox-chips">
                  {words.map(w => (
                    <span key={w} className="gbox-chip">{w}
                      <button type="button" aria-label={`Remove ${w}`} onClick={() => setWords(words.filter(x => x !== w))}><X size={12} /></button>
                    </span>
                  ))}
                  <input aria-label="Add a search word" value={word} placeholder={words.length ? 'Add another' : 'pattu saree'} maxLength={40}
                    onChange={e => setWord(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addWord(); } }}
                    onBlur={addWord} />
                </div>
              </div>
              {changed && (
                <div className="gbox-save">
                  <button type="button" className="gbox-btn" onClick={() => { setTitle(data.own.title ?? ''); setDesc(data.own.description ?? ''); setWords(data.own.searchWords ?? []); }}>Cancel</button>
                  <button type="button" className="btn-primary gbox-primary" disabled={update.isPending}
                    onClick={() => save({ seoTitle: title.trim() || null, seoDescription: desc.trim() || null, searchWords: words }, 'Saved. Google gets these words.')}>Save</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
