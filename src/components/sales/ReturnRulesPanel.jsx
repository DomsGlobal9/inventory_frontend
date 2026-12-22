import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useReturnRules, useSaveReturnRules } from '../../hooks/useCounterReturn';
import PageLoader from '../PageLoader';
import { SettingsPage, Section, Row, NumberBox, SaveBar, useUnsaved } from '../settings/SettingsKit';

/**
 * Settings → Returns & exchanges: how long after a sale the counter takes things back, and the most a salesperson may
 * pay back on one return. Beyond either, a manager takes the return. Redesigned 22 Dec 2026 in the Settings look
 * (SettingsKit): the old paragraph is now a line under each setting, and the one Unsaved changes bar.
 */
export default function ReturnRulesPanel() {
  const { data, isLoading } = useReturnRules();
  const save = useSaveReturnRules();
  const [f, setF] = useState(null);
  const pageRef = useRef(null);
  useEffect(() => {
    if (data && !f) setF({ days: data.returnWindowDays == null ? '' : String(data.returnWindowDays), max: data.counterReturnMax == null ? '' : String(data.counterReturnMax) });
  }, [data, f]);
  const unsaved = useUnsaved(f, setF, 'return rules that are not saved yet');
  if (isLoading || !f) return <PageLoader text="LOADING..." />;

  const submit = async () => {
    try {
      const saved = await save.mutateAsync({
        returnWindowDays: f.days === '' ? null : Number(f.days),
        counterReturnMax: f.max === '' ? null : Number(f.max)
      });
      const next = { days: saved.returnWindowDays == null ? '' : String(saved.returnWindowDays), max: saved.counterReturnMax == null ? '' : String(saved.counterReturnMax) };
      setF(next); unsaved.markSaved(next);
      toast.success('Saved.');
    } catch (err) { toast.error(err?.message || 'Could not save.'); }
  };

  return (
    <SettingsPage title="Returns and exchanges" help="settings-returns" dirty={unsaved.dirty} innerRef={pageRef}
      intro={<>Salespeople take returns at the counter from <strong>Returns → Take a return</strong>. Past these limits, a manager takes the return instead.</>}>
      <Section>
        <Row title="Take returns within" htmlFor="rr-days" desc="Days after the sale. Leave it empty to take returns any time."
          control={<NumberBox id="rr-days" value={f.days} onChange={(v) => setF(p => ({ ...p, days: v }))} after="days" width={80} placeholder="Any" />} />
        <Row title="A salesperson may pay back up to" htmlFor="rr-max"
          desc="On one return. Empty: no limit at this counter; at the POS till, empty means a manager approves every return."
          control={<NumberBox id="rr-max" value={f.max} onChange={(v) => setF(p => ({ ...p, max: v }))} before="₹" decimals width={110} placeholder="No limit" />} />
      </Section>
      <SaveBar show={unsaved.dirty} onSave={submit} onDiscard={unsaved.discard} saving={save.isPending} anchorRef={pageRef} saveId="rr-save" />
    </SettingsPage>
  );
}
