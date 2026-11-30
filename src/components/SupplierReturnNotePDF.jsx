import React from 'react';
import { Document, Page, Text, View } from '@react-pdf/renderer';
import { Letterhead, LetterheadFooter, pdfStyles as s, rupees, printDate } from './pdf/Letterhead';

/**
 * The return note for a credit delivery (sale or return, 30 Nov 2026): what went back to the supplier and when,
 * then the whole delivery -- came, sold, lost, bought out, given back -- and what the shop owes and has paid.
 * Built from GET /supplier-credit/deliveries/:id/statement. Money prints as "Rs." (Helvetica has no rupee sign).
 */

const qty = (n, unit) => {
  const v = Number(n || 0);
  const text = v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return unit === 'METRE' ? `${text} m` : unit === 'KILOGRAM' ? `${text} kg` : text;
};

const BACK = { n: '6%', item: '54%', qty: '16%', at: '24%' };
const ALL = { item: '28%', came: '8%', sold: '8%', lost: '8%', bought: '9%', back: '9%', price: '14%', owed: '16%' };

const SupplierReturnNotePDF = ({ st, shop = {}, logo = null }) => {
  if (!st) return null;
  const unitOf = new Map((st.lines || []).map(l => [l.sku || l.name, l.unit]));
  const back = st.returnNote || [];
  const supplier = st.supplier || {};

  return (
    <Document title={`Return note ${st.number}`} author={shop.businessName || undefined}>
      <Page size="A4" style={s.page}>
        <Letterhead
          shop={shop}
          logo={logo}
          title="RETURN NOTE"
          number={st.number}
          meta={[
            ['Received', st.receivedOn],
            ['Due', st.dueOn],
            ['Supplier challan', st.challanNo]
          ]}
        />

        <View style={s.boxes}>
          <View style={s.box}>
            <Text style={s.boxTitle}>Supplier</Text>
            <Text style={s.boxName}>{supplier.name || '—'}</Text>
            {supplier.phone ? <Text style={s.boxLine}>{supplier.phone}</Text> : null}
            {supplier.gstin ? <Text style={s.boxLine}>GSTIN: {supplier.gstin}</Text> : null}
          </View>
          <View style={s.boxGap} />
          <View style={s.box}>
            <Text style={s.boxTitle}>Terms</Text>
            <Text style={s.boxLine}>On credit (sale or return): the shop pays the agreed price for pieces sold, lost or kept, and gives back the rest.</Text>
          </View>
        </View>

        <Text style={[s.boxTitle, { marginBottom: 4 }]}>Given back to the supplier</Text>
        <View style={s.table}>
          <View style={s.headRow} fixed>
            <Text style={[s.th, { width: BACK.n }]}>#</Text>
            <Text style={[s.th, { width: BACK.item }]}>Item</Text>
            <Text style={[s.th, s.right, { width: BACK.qty }]}>Qty</Text>
            <Text style={[s.th, s.right, { width: BACK.at }]}>Date</Text>
          </View>
          {back.length === 0 ? (
            <View style={s.row}><Text style={[s.td, { color: '#6b7280' }]}>Nothing given back yet.</Text></View>
          ) : back.map((r, i) => (
            <View style={s.row} key={i} wrap={false}>
              <Text style={[s.td, { width: BACK.n }]}>{i + 1}</Text>
              <View style={{ width: BACK.item, paddingRight: 6 }}>
                <Text style={s.td}>{r.name || 'Item'}</Text>
                {r.sku ? <Text style={s.sub}>{r.sku}</Text> : null}
              </View>
              <Text style={[s.td, s.right, { width: BACK.qty }]}>{qty(r.quantity, unitOf.get(r.sku || r.name))}</Text>
              <Text style={[s.td, s.right, { width: BACK.at }]}>{printDate(r.at, true)}</Text>
            </View>
          ))}
        </View>

        <Text style={[s.boxTitle, { marginTop: 18, marginBottom: 4 }]}>The whole delivery</Text>
        <View style={s.table}>
          <View style={s.headRow}>
            <Text style={[s.th, { width: ALL.item }]}>Item</Text>
            <Text style={[s.th, s.right, { width: ALL.came }]}>Came</Text>
            <Text style={[s.th, s.right, { width: ALL.sold }]}>Sold</Text>
            <Text style={[s.th, s.right, { width: ALL.lost }]}>Lost</Text>
            <Text style={[s.th, s.right, { width: ALL.bought }]}>Kept</Text>
            <Text style={[s.th, s.right, { width: ALL.back }]}>Back</Text>
            <Text style={[s.th, s.right, { width: ALL.price }]}>Agreed</Text>
            <Text style={[s.th, s.right, { width: ALL.owed }]}>Owed</Text>
          </View>
          {(st.lines || []).map((l, i) => (
            <View style={s.row} key={i} wrap={false}>
              <View style={{ width: ALL.item, paddingRight: 6 }}>
                <Text style={s.td}>{l.name || 'Item'}</Text>
                {l.sku ? <Text style={s.sub}>{l.sku}</Text> : null}
              </View>
              <Text style={[s.td, s.right, { width: ALL.came }]}>{qty(l.in, l.unit)}</Text>
              <Text style={[s.td, s.right, { width: ALL.sold }]}>{qty(l.sold, l.unit)}</Text>
              <Text style={[s.td, s.right, { width: ALL.lost }]}>{qty(l.lostOrDamaged, l.unit)}</Text>
              <Text style={[s.td, s.right, { width: ALL.bought }]}>{qty(l.boughtOut, l.unit)}</Text>
              <Text style={[s.td, s.right, { width: ALL.back }]}>{qty(l.givenBack, l.unit)}</Text>
              <Text style={[s.td, s.right, { width: ALL.price }]}>{rupees(l.agreedPrice)}</Text>
              <Text style={[s.td, s.right, { width: ALL.owed }]}>{rupees(l.owed)}</Text>
            </View>
          ))}
        </View>

        <View style={s.totals} wrap={false}>
          <View style={s.totalRow}><Text>Owed for pieces sold, lost or kept</Text><Text>{rupees(st.money?.owed)}</Text></View>
          <View style={s.totalRow}><Text>Paid</Text><Text>{rupees(st.money?.paid)}</Text></View>
          <View style={s.grandRow}><Text style={s.grand}>Still to pay</Text><Text style={s.grand}>{rupees(st.money?.balance)}</Text></View>
        </View>

        {(st.refused || []).length ? (
          <View style={s.note} wrap={false}>
            <Text style={s.noteTitle}>Not taken back by the supplier (the shop's now)</Text>
            {st.refused.map((r, i) => <Text key={i} style={{ fontSize: 8.5 }}>{r.name}: {qty(r.quantity)}{r.reason ? ` (${r.reason})` : ''}</Text>)}
          </View>
        ) : null}

        <View style={s.signatures} wrap={false}>
          <View style={s.signature}><Text style={s.signatureLabel}>Taken back by (supplier)</Text></View>
          <View style={s.signature}><Text style={s.signatureLabel}>Handed over by (shop)</Text></View>
        </View>

        <LetterheadFooter shop={shop} label={`Return note ${st.number}`} />
      </Page>
    </Document>
  );
};

export default SupplierReturnNotePDF;
