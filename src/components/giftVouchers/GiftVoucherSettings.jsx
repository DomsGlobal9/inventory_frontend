import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useGiftVoucherSettings, useSaveGiftVoucherSettings } from '../../hooks/useGiftVouchers';
import { usePermission } from '../../hooks/usePermission';
import PageLoader from '../PageLoader';
import LoadFailed from '../LoadFailed';
import TickWarning from '../common/TickWarning';
import { SettingsPage, Section, Row, Switch, NumberBox, SaveBar, useUnsaved } from '../settings/SettingsKit';

/**
 * Settings → Gift vouchers: on or off, how long a voucher lasts, and the smallest and largest. Vouchers are sold and
 * spent at the POS till; Inventory holds every balance. Redesigned 22 Dec 2026 in the Settings look (SettingsKit):
 * one-line settings and the one Unsaved changes bar. Someone without voucher:manage sees it, unchangeable.
 */
export default function GiftVoucherSettings() {
  const { data, isLoading, isError, error, refetch } = useGiftVoucherSettings();
  const save = useSaveGiftVoucherSettings();
  const { can } = usePermission();
  const mayChange = can('voucher:manage');
  const [f, setF] = useState(null);
  const pageRef = useRef(null);

  useEffect(() => {
    if (data && !f) setF(fromServer(data));
  }, [data, f]);
  const unsaved = useUnsaved(f, setF, 'gift voucher settings that are not saved yet');
  if (isError) return <LoadFailed what="the gift voucher settings" error={error} onRetry={refetch} />;
  if (isLoading || !f) return <PageLoader text="LOADING..." />;
  const set = (k) => (v) => setF(p => ({ ...p, [k]: v }));

  const submit = async () => {
    // A problem pops up (owner rule: warnings are pop-ups, never text in the page).
    const months = Number(f.validMonths), min = Math.round(Number(f.min) * 100), max = Math.round(Number(f.max) * 100);
    if (!Number.isInteger(months) || months < 1 || months > 60) return toast.error('Vouchers can be valid for 1 to 60 months.');
    if (!(min >= 100)) return toast.error('The smallest voucher is at least ₹1.');
    if (!(max >= min)) return toast.error('The largest voucher cannot be smaller than the smallest.');
    try {
      const saved = await save.mutateAsync({ enabled: f.enabled, validMonths: months, minPaise: min, maxPaise: max });
      const next = saved && saved.validMonths != null ? fromServer(saved) : f;
      setF(next); unsaved.markSaved(next);
      toast.success('Gift voucher settings saved');
    } catch (err) { toast.error(err?.message || 'That did not save. Try again.'); }
  };

  return (
    <SettingsPage title="Gift vouchers" help="gift-vouchers" dirty={unsaved.dirty} innerRef={pageRef}
      intro="Sold and used at your POS tills, one balance for every till. No GST when sold: GST is charged on the goods when a voucher is used.">
      <Section>
        <Row title="Sell gift vouchers at the till" desc="Vouchers already sold can always be used, even if this is switched off."
          control={<Switch id="gv-on" on={f.enabled} disabled={!mayChange} onChange={set('enabled')} label="Sell gift vouchers at the till" />}>
          {f.enabled ? <TickWarning show style={{ margin: 0 }}>Cashiers can sell vouchers. Money taken for a voucher is owed to the customer until they spend it.</TickWarning> : null}
        </Row>
      </Section>
      <Section title="Each voucher"
        desc={<>A voucher still unused when it expires stays with the shop. Staff can extend one before it expires on the <Link to="/customers/gift-vouchers">Gift vouchers</Link> page. Cash of ₹2,00,000 or more for one voucher is always refused (section 269ST).</>}>
        <Row title="Valid for" htmlFor="gv-months" desc="1 to 60 months from the day it is sold."
          control={<NumberBox id="gv-months" value={f.validMonths} onChange={set('validMonths')} after="months" width={72} disabled={!mayChange} />} />
        <Row title="Smallest voucher" htmlFor="gv-min"
          control={<NumberBox id="gv-min" value={f.min} onChange={set('min')} before="₹" decimals disabled={!mayChange} />} />
        <Row title="Largest voucher" htmlFor="gv-max"
          control={<NumberBox id="gv-max" value={f.max} onChange={set('max')} before="₹" decimals width={110} disabled={!mayChange} />} />
      </Section>
      {mayChange && <SaveBar show={unsaved.dirty} onSave={submit} onDiscard={unsaved.discard} saving={save.isPending} anchorRef={pageRef} saveId="gv-save" />}
    </SettingsPage>
  );
}

function fromServer(d) {
  return { enabled: !!d.enabled, validMonths: String(d.validMonths), min: String(d.minPaise / 100), max: String(d.maxPaise / 100) };
}
