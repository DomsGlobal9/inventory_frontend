import React, { useEffect, useState } from 'react';
import PageHelp from '../common/PageHelp';
import toast from 'react-hot-toast';
import { useFabrics, useSetFabrics } from '../../hooks/useFabrics';
import { useShopSetup, SELLS_OPTIONS } from '../../hooks/useShopSetup';
import { useAuth } from '../../context/AuthContext';
import { holdsEverything } from '../../lib/authority';
import { fromBase, toBase } from '../../lib/units';
import { useBoutiqueLink } from './BoutiquePanel';

/**
 * Settings → What you sell (13 Nov 2026; PLAN-onboarding-setup.md, PLAN-fabrics.md).
 *
 * What the shop sells -- ready-made, fabrics or both -- is set by ScaleEzy in the Platform Console (27 Nov 2026; at
 * onboarding, or when the client asks). Shown here, not changed here; it switches everything by the metre on or off.
 * Below it, for a shop that sells fabric: the shortest length sold, the usual roll, and the online shop's quick lengths
 * (typed in metres, kept in centimetres).
 */
const CUTS = [10, 25, 50, 100];
const m = (cm) => String(fromBase(cm, 'METRE'));

const chip = (on) => ({
  border: `1px solid ${on ? 'var(--brand-solid, #A6D92B)' : 'var(--border-light, #e5e7eb)'}`,
  background: on ? 'rgba(166, 217, 43, 0.16)' : 'transparent', color: 'var(--text-primary)',
  borderRadius: 999, padding: '6px 12px', fontSize: 13, cursor: 'pointer', fontWeight: on ? 700 : 500
});

export default function FabricsPanel() {
  const { user } = useAuth();
  const isOwner = !!user && holdsEverything(user);
  const { data, isLoading } = useFabrics();
  const { data: setup } = useShopSetup();
  const { data: boutique } = useBoutiqueLink();
  const save = useSetFabrics();
  const [roll, setRoll] = useState('');
  const [quick, setQuick] = useState('');
  useEffect(() => {
    if (!data) return;
    setRoll(m(data.fabricRollSize));
    setQuick(data.fabricQuickLengths.map(m).join(', '));
  }, [data]);

  if (isLoading || !data) return <div style={{ color: 'var(--text-muted)' }}>Loading…</div>;

  const failed = (e) => toast.error(e?.response?.data?.message ?? e?.message ?? 'That could not be saved. Try again.');
  const send = (patch, done) => save.mutate(patch, { onSuccess: () => toast.success(done), onError: failed });
  const saveRoll = () => {
    const cm = toBase(roll, 'METRE');
    if (cm === null || cm < 100) { toast.error('A roll is at least 1 m, like 25.'); return; }
    if (cm !== data.fabricRollSize) send({ fabricRollSize: cm }, 'Roll length saved');
  };
  const saveQuick = () => {
    const parts = quick.split(/[,\s]+/).filter(Boolean).map(t => toBase(t, 'METRE'));
    if (!parts.length || parts.some(p => p === null || p < 1)) { toast.error('Give lengths in metres, like 1, 2.5, 5.5.'); return; }
    send({ fabricQuickLengths: parts }, 'Quick lengths saved');
  };
  // What the shop sells: set by ScaleEzy. A shop not set yet shows that, and what the app goes by meanwhile.
  const sells = data.sells ?? null;
  const shown = SELLS_OPTIONS.find(o => o.value === sells) ?? null;
  void boutique; void isOwner;

  const row = { display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start', padding: '14px 0', borderBottom: '1px solid var(--border-light, #e5e7eb)', flexWrap: 'wrap' };
  return (
    <div style={{ display: 'grid' }}>
      <div className="page-title-row" style={{ marginBottom: 6 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>What you sell</h2>
        <PageHelp id="settings-fabrics" />
      </div>
      <p style={{ margin: '0 0 14px', color: 'var(--text-muted)', fontSize: 13 }}>
        This decides how products are added and displayed. With ready-made garments only, length-based
        options remain hidden; fabrics are sold by the metre and accessories by the packet.
      </p>

      <div data-sells-shown style={{ border: '1px solid var(--border-light, #e5e7eb)', borderRadius: 10, maxWidth: 720, padding: '14px 16px', display: 'flex', gap: 14, alignItems: 'flex-start', background: shown ? 'rgba(166, 217, 43, 0.1)' : 'transparent', boxShadow: shown ? 'inset 3px 0 0 #164B1E' : 'none' }}>
        <span style={{ display: 'grid', gap: 2 }}>
          <strong style={{ fontSize: 14 }}>{shown ? shown.title : 'Not set yet'}</strong>
          <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{shown ? shown.line : 'ScaleEzy sets this for your shop. Until then, the app goes by the products you already have.'}</span>
        </span>
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>This is set by ScaleEzy for your shop. To change it, contact ScaleEzy.</p>

      {data.fabricsOn && (
        <div id="fabric-options">
          <div style={row}>
            <div>
              <strong>Minimum cut length</strong>
              <p style={{ margin: '2px 0 0', color: 'var(--text-muted)', fontSize: 12.5, maxWidth: 560 }}>
                All fabric sales are made in multiples of this length. It can be set individually for each fabric.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {CUTS.map(c => (
                <button key={c} type="button" style={chip(data.fabricMinCut === c)} aria-pressed={data.fabricMinCut === c}
                  onClick={() => data.fabricMinCut !== c && send({ fabricMinCut: c }, `Minimum cut length: ${m(c)} m`)}>{m(c)} m</button>
              ))}
            </div>
          </div>

          <div style={row}>
            <div>
              <strong>Usual roll length</strong>
              <p style={{ margin: '2px 0 0', color: 'var(--text-muted)', fontSize: 12.5, maxWidth: 560 }}>Filled in for new fabric bought in rolls.</p>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input className="input-field" inputMode="decimal" value={roll} onChange={e => setRoll(e.target.value)} onBlur={saveRoll} style={{ width: 90 }} aria-label="Usual roll length in metres" />
              <span style={{ color: 'var(--text-muted)' }}>m per roll</span>
            </label>
          </div>

          <div style={{ ...row, borderBottom: 0 }}>
            <div>
              <strong>Quick lengths in the online shop</strong>
              <p style={{ margin: '2px 0 0', color: 'var(--text-muted)', fontSize: 12.5, maxWidth: 560 }}>
                One-tap lengths on the product page, in metres. For example 1 m, 2.5 m for a blouse, 5.5 m for a saree. Shoppers can also type any length.
              </p>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input className="input-field" aria-label="Quick lengths in metres, separated by commas" value={quick} onChange={e => setQuick(e.target.value)} onBlur={saveQuick} style={{ width: 160 }} />
              <span style={{ color: 'var(--text-muted)' }}>m</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
