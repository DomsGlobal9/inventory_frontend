import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Mail, Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import LoadFailed from '../../components/LoadFailed';
import ConfirmModal from '../../components/ConfirmModal';
import { useAdminLeads, useUpdateLead, useConvertLead } from '../../hooks/admin/useAdminConsole';
import { APPS, SELLS, labels, toggleApp } from '../../lib/apps';
import { Chips, ConsolePage, CopyButton, Empty, Search, Tag, Waiting, ago, dayName, when } from '../../components/admin/ConsoleKit';

const STATUS = { NEW: ['red', 'New'], CONTACTED: ['amb', 'Contacted'], QUALIFIED: ['ok', 'Good fit'], CONVERTED: ['', 'Joined'], REJECTED: ['', 'Not now'] };
// CONVERTED is absent on purpose: only the convert action sets it, because it also records which shop the lead became.
const MANUAL = ['NEW', 'CONTACTED', 'QUALIFIED', 'REJECTED'];
const GUIDE = <><p>Shops that asked to join from the website. Nothing is made for them until you press <b>Make their shop</b>.</p><p>Call them first, note what was said, and set how it went.</p></>;

const Pick = ({ role, on, label, hint, onClick }) => <button type="button" role={role} aria-checked={on} onClick={onClick}><b>{label}</b><span>{hint}</span></button>;

export default function LeadsPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [made, setMade] = useState(null);
  const [convert, setConvert] = useState(null);
  // The apps to make the shop with: what the shop asked for, until it is corrected here after the call.
  const [plans, setPlans] = useState({});
  const planOf = (lead) => plans[lead.id] ?? { modules: lead.modules ?? [], sells: lead.sells ?? '' };
  const plan = (lead, change) => setPlans(p => ({ ...p, [lead.id]: { ...planOf(lead), ...change } }));
  const askToMake = (lead) => {
    const p = planOf(lead);
    const missing = !p.modules.length ? 'Choose at least one app for this shop.'
      : p.modules.includes('inventory') && !p.sells ? 'Choose what the shop sells.' : '';
    if (missing) return toast.error(missing);
    setConvert({ ...lead, plan: p });
  };
  const { data, isLoading, isError, error, refetch } = useAdminLeads({ status: status || undefined, search: search || undefined, page });
  const update = useUpdateLead();
  const makeShop = useConvertLead();

  const leads = data?.data ?? [];
  const counts = data?.meta?.countsByStatus ?? {};
  const total = data?.meta?.total ?? 0, pages = data?.meta?.totalPages ?? 1;
  const draft = (id, notes) => setDrafts(d => ({ ...d, [id]: notes }));

  return (
    <ConsolePage title="Leads" guide={GUIDE}>
      {made && (
        <section className="cx-box" style={{ marginBottom: 14 }}>
          <h2>{made.companyName} is ready</h2>
          <dl className="cx-kv" style={{ marginTop: 12 }}><dt>Shop id</dt><dd>{made.clientId}</dd><dt>Email</dt><dd>{made.adminEmail}</dd><dt>Password</dt><dd><code>{made.tempPassword}</code></dd></dl>
          {made.modules?.problem && <p>{made.modules.problem} Switch them on from the shop's Apps tab.</p>}
          <p>Send these to the owner. You can see the password again on the shop's Team tab.</p>
          <div className="cx-btns">
            <CopyButton className="btn-primary" text={`Shop: ${made.clientId}\nEmail: ${made.adminEmail}\nPassword: ${made.tempPassword}`}>Copy all</CopyButton>
            <Link className="btn-secondary" to={`/platformconsole/clients/${made.clientId}`}>Open this shop</Link>
            <button type="button" className="btn-secondary" onClick={() => setMade(null)}>Close</button>
          </div>
        </section>
      )}
      <div className="cx-tools">
        {/* A new filter always starts at page 1, or page 3 of a one-page answer shows nothing. */}
        <Search value={search} onChange={v => { setSearch(v); setPage(1); }} label="Find a name, email or phone" />
        <Chips value={status} onChange={v => { setStatus(v); setPage(1); }} items={[{ id: '', label: 'All', count: Object.values(counts).reduce((a, b) => a + b, 0) }, ...Object.keys(STATUS).map(id => ({ id, label: STATUS[id][1], count: counts[id] ?? 0 }))]} />
      </div>

      {isLoading ? <Waiting /> : isError ? <LoadFailed what="leads" error={error} onRetry={refetch} />
        : leads.length === 0 ? <Empty>{search || status ? 'No lead matches.' : 'Nobody has asked to join yet.'}</Empty> : (
          <div className="cx-list" style={{ '--cols': 'minmax(0, 1.5fr) minmax(0, 1.2fr) 140px 110px' }}>
            {leads.map(lead => {
              const [tone, word] = STATUS[lead.status] ?? STATUS.NEW;
              const isOpen = open === lead.id;
              const notes = drafts[lead.id] ?? lead.notes ?? '';
              const saving = update.isPending && update.variables?.id === lead.id;
              return (
                <React.Fragment key={lead.id}>
                  <button type="button" className="cx-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : lead.id)}>
                    <span><span className="cx-nm">{lead.companyName}</span><span className="cx-s">{lead.contactName}</span></span>
                    <span className="cx-x">{lead.phone}</span>
                    <span className="cx-h cx-s">{ago(lead.createdAt)}</span>
                    <span className="cx-r"><Tag tone={tone}>{word}</Tag></span>
                  </button>
                  {isOpen && (
                    <div className="cx-open">
                      <div className="cx-btns" style={{ marginTop: 0 }}>
                        <a className="btn-primary" href={`tel:${lead.phone.replace(/\s/g, '')}`}><Phone size={16} /> Call</a>
                        <a className="btn-secondary" href={`mailto:${lead.email}`}><Mail size={16} /> Email</a>
                      </div>
                      <dl className="cx-kv"><dt>Email</dt><dd>{lead.email}</dd><dt>Asked</dt><dd>{when(lead.createdAt)}</dd><dt>Wants</dt><dd data-testid="lead-wants">{labels(APPS, lead.modules) || 'Not chosen. Ask on the call.'}{lead.sells ? `. Sells: ${labels(SELLS, [lead.sells])}` : ''}</dd>{lead.message && <><dt>Message</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{lead.message}</dd></>}</dl>
                      {lead.status === 'CONVERTED' ? (
                        <div>Joined{lead.convertedAt ? ` on ${dayName(lead.convertedAt)}` : ''}. <Link className="cx-link" to={`/platformconsole/clients/${lead.convertedClientId}`}>Open {lead.convertedClientId}</Link></div>
                      ) : <>
                        <div className="cx-pickline"><Chips label="How did it go?" value={lead.status} disabled={update.isPending} onChange={s => s !== lead.status && update.mutate({ id: lead.id, status: s })} items={MANUAL.map(id => ({ id, label: STATUS[id][1] }))} /></div>
                        <label className="cx-field">Notes
                          <textarea className="input-field" rows={3} value={notes} placeholder="What was said, and when to call again" onChange={e => draft(lead.id, e.target.value)} style={{ resize: 'vertical' }} />
                        </label>
                        <div className="cx-field"><span>Apps for this shop</span>
                          <div className="cx-pick" role="group" aria-label="Apps for this shop">
                            {APPS.map(o => <Pick key={o.value} role="checkbox" on={planOf(lead).modules.includes(o.value)} label={o.label} hint={o.hint} onClick={() => plan(lead, { modules: toggleApp(planOf(lead).modules, o.value) })} />)}
                          </div>
                        </div>
                        {planOf(lead).modules.includes('inventory') && (
                          <div className="cx-field"><span>What the shop sells</span>
                            <div className="cx-pick" role="radiogroup" aria-label="What the shop sells">
                              {SELLS.map(o => <Pick key={o.value} role="radio" on={planOf(lead).sells === o.value} label={o.label} hint={o.hint} onClick={() => plan(lead, { sells: o.value })} />)}
                            </div>
                          </div>
                        )}
                        <div className="cx-btns" style={{ marginTop: 0 }}>
                          {notes !== (lead.notes ?? '') && <>
                            <button type="button" className="btn-secondary" disabled={saving} onClick={() => update.mutate({ id: lead.id, notes }, { onSuccess: () => { draft(lead.id, undefined); toast.success('Notes saved'); } })}>{saving ? 'Saving…' : 'Save notes'}</button>
                            <button type="button" className="btn-secondary" onClick={() => draft(lead.id, undefined)}>Cancel</button>
                          </>}
                          <button type="button" className="btn-primary" disabled={makeShop.isPending} onClick={() => askToMake(lead)}>{makeShop.isPending && <Loader2 size={16} className="animate-spin" />}{makeShop.isPending ? 'Making the shop…' : 'Make their shop'}</button>
                        </div>
                      </>}
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}
      {pages > 1 && (
        <div className="cx-pager">
          <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Earlier</button>
          <span>{(page - 1) * 25 + 1} to {Math.min(page * 25, total)} of {total}</span>
          <button type="button" className="btn-secondary" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next</button>
        </div>
      )}
      <ConfirmModal isOpen={!!convert} onClose={() => setConvert(null)} title="Make this shop?" confirmText="Make their shop" confirmStyle="primary"
        message={convert ? `A shop is made for ${convert.companyName} with ${labels(APPS, convert.plan.modules)}, and a login is emailed to ${convert.email}.` : ''}
        onConfirm={() => makeShop.mutateAsync({ id: convert.id, modules: convert.plan.modules, ...(convert.plan.modules.includes('inventory') ? { sells: convert.plan.sells } : {}) }).then(res => { setMade({ ...res, companyName: convert.companyName }); setOpen(null); toast.success(`${convert.companyName} is ready`); })} />
    </ConsolePage>
  );
}
