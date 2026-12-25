import React from 'react';

/**
 * One parcel's ADDRESS SLIP: the same whether printed alone (pages/sales/ParcelLabel) or many at once
 * (pages/sales/ParcelLabels). 100 × 150 mm; on an A4 sheet four of them, a little shorter. Black on white
 * whatever the app's theme -- it is paper. Data: GET /shipping/dispatches/:id/label or POST /shipping/labels.
 *
 * Owner 9 Dec: a shop that sends with DTDC, Delhivery, India Post... gets the courier's OWN label (their
 * barcode, AWB, cash-on-delivery) at the counter. So this is not a courier label: no barcode (a second one on
 * the box can be scanned by mistake) and no COD box for couriers. It is the address -- big To, From to return
 * to, the order number -- so nobody hand-writes it. Only for Our delivery, where the delivery person has no
 * other paper, does it say how much cash to collect. (ScaleEzy Logistics prints its own full labels.)
 */
const money = (v) => `₹${Number(v ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const LABEL_CSS = `
  .label-paper { width: 100mm; min-height: 0; background: #fff; color: #000; border: 1.5px solid #000;
    font-family: Arial, 'Noto Sans Telugu', 'Noto Sans', sans-serif; box-sizing: border-box; display: flex; flex-direction: column; }
  .label-paper .row { border-bottom: 1.5px solid #000; padding: 3mm 4mm; }
  .label-paper .row:last-child { border-bottom: 0; }
  .label-paper .k { font-size: 8pt; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; margin-bottom: 1mm; }
  .label-paper .to-name { font-size: 17pt; font-weight: 700; line-height: 1.2; }
  .label-paper .to-addr { font-size: 13pt; line-height: 1.35; white-space: pre-line; overflow-wrap: anywhere; margin-top: 1mm; }
  .label-paper .to-phone { font-size: 15pt; font-weight: 700; margin-top: 2mm; }
  .label-paper .big { font-size: 13pt; font-weight: 700; line-height: 1.25; }
  .label-paper .small { font-size: 9pt; line-height: 1.3; white-space: pre-line; overflow-wrap: anywhere; }
  .label-paper .split { display: flex; justify-content: space-between; gap: 3mm; align-items: center; }
  .label-paper .cod { border: 2px solid #000; padding: 2mm 3mm; text-align: center; font-size: 10pt; }
  .label-paper .cod b { display: block; font-size: 15pt; }
  .label-paper.short { min-height: 0; height: auto; }
  .label-paper.short .row { padding: 2.2mm 3.5mm; }
`;

export default function LabelCard({ data, short = false }) {
  const p = data.parcel;
  const ours = p.needsNumber === false && !p.pickup; // Our delivery: the shop's own person takes it
  const sent = new Date(p.sentAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <div className={`label-paper${short ? ' short' : ''}`} data-label={p.dispatchNumber}>
      <div className="row" style={{ paddingTop: '5mm', paddingBottom: '5mm' }}>
        <div className="k">To</div>
        <div className="to-name">{data.to.name || 'Customer'}</div>
        {data.to.address && <div className="to-addr">{data.to.address}</div>}
        {data.to.phone && <div className="to-phone">Ph: {data.to.phone}</div>}
        {!data.to.address && <div className="small" style={{ marginTop: '1mm' }}>No address on this order: write it by hand.</div>}
      </div>

      <div className="row split">
        <div>
          <div className="k">Order</div>
          <div className="big">{data.orderNumber}</div>
          <div className="small">{p.contents ?? `${p.pieces} ${p.pieces === 1 ? 'piece' : 'pieces'}`} · {sent}</div>
        </div>
        {ours ? (
          <div className="cod" style={{ minWidth: '38mm' }}>
            {data.cashToCollect > 0
              ? <>Collect<b data-cod>{money(data.cashToCollect)}</b>from the customer</>
              : data.cashWithParcel
                ? <><b data-cod>NO CASH</b>Collected with {data.cashWithParcel}</>
                : <><b data-cod>PAID</b>Collect nothing</>}
          </div>
        ) : p.courierName ? (
          <div style={{ textAlign: 'right' }}>
            <div className="k">Going by</div>
            <div className="big">{p.courierName}</div>
          </div>
        ) : null}
      </div>

      <div className="row">
        <div className="k">From (return here if not delivered)</div>
        <div className="small" style={{ fontWeight: 700 }}>{data.from.name || ''}</div>
        {data.from.address && <div className="small">{data.from.address}</div>}
        {data.from.phone && <div className="small">Ph: {data.from.phone}</div>}
      </div>
    </div>
  );
}
