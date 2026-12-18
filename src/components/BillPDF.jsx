import React from 'react';
import { Document, Page, Text, View } from '@react-pdf/renderer';
import { Letterhead, LetterheadFooter, pdfStyles as s, rupees, printDate } from './pdf/Letterhead';
import { gstStateName } from '../utils/gstStates';

/*
 * What the document is (18 Dec 2026, an online order's invoice too): GST charged by a registered shop makes it a TAX
 * INVOICE, a composition shop's a BILL OF SUPPLY (which must say so), anything else a plain BILL. Frozen on the order.
 */
const HEADING = { TAX_INVOICE: 'TAX INVOICE', BILL_OF_SUPPLY: 'BILL OF SUPPLY' };

/**
 * A counter sale's bill, as a PDF: what Send on WhatsApp gives the customer.
 *
 * The printed 80 mm receipt stays a web page (it prints ₹ and Telugu names, which the PDF fonts
 * cannot). This is the same sale in the shop's letterhead, built from the same receipt data, so
 * the two never disagree: every line, every discount with its reason, the payments and the change.
 * Money is written "Rs." -- Helvetica has no rupee sign.
 */

const METHOD = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', POINTS: 'Loyalty points', CREDIT: 'Store credit', VOUCHER: 'Gift voucher', ONLINE: 'Online (Razorpay)', BANK_TRANSFER: 'Bank transfer', CHEQUE: 'Cheque' };
const COLS = { n: '5%', item: '47%', qty: '10%', price: '19%', value: '19%' };

const BillPDF = ({ sale, logo = null }) => {
  if (!sale) return null;
  const shop = {
    businessName: sale.shop?.name || sale.store?.name,
    businessAddress: sale.shop?.address,
    businessPhone: sale.shop?.phone,
    gstNumber: sale.shop?.gstNumber
  };
  const payments = (sale.payments || []).filter(p => p.kind === 'PAYMENT');
  const refunds = (sale.payments || []).filter(p => p.kind === 'REFUND');
  const change = payments.reduce((sum, p) => sum + (Number(p.changeGiven) || 0), 0);
  // A tax invoice only when tax was actually charged on it; a registered shop's untaxed sale stays a bill.
  const heading = (sale.documentKind === 'TAX_INVOICE' && !(sale.gst || []).length) ? 'BILL' : (HEADING[sale.documentKind] || 'BILL');
  // Where it was supplied: the order's own, or -- for a sale inside the shop's state -- the state in the shop's GSTIN.
  const supplyCode = sale.placeOfSupply || (!sale.interState && /^\d{2}/.test(sale.shop?.gstNumber || '') ? sale.shop.gstNumber.slice(0, 2) : null);
  const supply = supplyCode ? `${gstStateName(supplyCode) || 'State'} (${supplyCode})` : null;

  return (
    <Document title={`${heading === 'BILL' ? 'Bill' : heading === 'TAX INVOICE' ? 'Tax invoice' : 'Bill of supply'} ${sale.orderNumber}`} author={shop.businessName || undefined}>
      <Page size="A4" style={s.page}>
        <Letterhead
          shop={shop}
          logo={logo}
          title={heading}
          number={sale.orderNumber}
          meta={[
            ['Date', printDate(sale.createdAt, true)],
            ['Store', sale.store?.name],
            ...(sale.atCounter === false ? [] : [['Sold by', sale.soldBy]]),
            ...(heading !== 'BILL' && supply ? [['Place of supply', supply]] : [])
          ]}
        />

        {sale.customer?.name ? (
          <View style={s.boxes}>
            <View style={s.box}>
              <Text style={s.boxTitle}>Customer</Text>
              <Text style={s.boxName}>{sale.customer.name}</Text>
              {sale.customer.phoneMasked ? <Text style={s.boxLine}>{sale.customer.phoneMasked}</Text> : null}
            </View>
            {sale.buyer ? (
              <View style={s.box}>
                <Text style={s.boxTitle}>Bill to</Text>
                <Text style={s.boxName}>{sale.buyer.name || sale.customer.name}</Text>
                {sale.buyer.gstin ? <Text style={s.boxLine}>GSTIN {sale.buyer.gstin}</Text> : null}
                {sale.buyer.address ? <Text style={s.boxLine}>{sale.buyer.address}</Text> : null}
              </View>
            ) : null}
            {sale.shipTo ? (
              <View style={s.box}>
                <Text style={s.boxTitle}>Ship to</Text>
                <Text style={s.boxLine}>{sale.shipTo}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={s.table}>
          <View style={s.headRow} fixed>
            <Text style={[s.th, { width: COLS.n }]}>#</Text>
            <Text style={[s.th, { width: COLS.item }]}>Item</Text>
            <Text style={[s.th, s.right, { width: COLS.qty }]}>Qty</Text>
            <Text style={[s.th, s.right, { width: COLS.price }]}>Price</Text>
            <Text style={[s.th, s.right, { width: COLS.value }]}>Amount</Text>
          </View>
          {(sale.items || []).map((item, index) => {
            const variant = [item.colorName, item.size].filter(Boolean).join(' / ');
            const gross = (Number(item.listUnitPrice) || 0) * (Number(item.quantity) || 0);
            return (
              <View style={s.row} key={item.id || index} wrap={false}>
                <Text style={[s.td, { width: COLS.n }]}>{index + 1}</Text>
                <View style={{ width: COLS.item, paddingRight: 6 }}>
                  <Text style={s.td}>{item.title}{variant ? ` — ${variant}` : ''}</Text>
                  {(sale.gst || []).length > 0 && item.taxRateBps != null ? (
                    <Text style={{ fontSize: 8, color: '#6b7280' }}>{item.hsnCode ? `${String(item.hsnCode).startsWith("99") ? "SAC" : "HSN"} ${item.hsnCode} · ` : ''}GST {item.taxRateBps / 100}%</Text>
                  ) : null}
                  {(item.discounts || []).filter(d => d.amount > 0).map((d, i) => (
                    <Text key={i} style={s.sub}>{d.title}: -{rupees(d.amount)}</Text>
                  ))}
                </View>
                <Text style={[s.td, s.right, { width: COLS.qty }]}>{item.quantity}</Text>
                <Text style={[s.td, s.right, { width: COLS.price }]}>{rupees(item.listUnitPrice)}</Text>
                <Text style={[s.td, s.right, { width: COLS.value }]}>{rupees(gross)}</Text>
              </View>
            );
          })}
        </View>

        <View style={s.totals} wrap={false}>
          {sale.discountAmount > 0 ? (
            <View style={s.totalRow}>
              <Text style={{ color: '#6b7280' }}>Discounts</Text>
              <Text>-{rupees(sale.discountAmount)}</Text>
            </View>
          ) : null}
          {sale.taxAmount > 0 && !((sale.gst || []).length > 0) ? (
            <View style={s.totalRow}><Text style={{ color: '#6b7280' }}>Tax</Text><Text>{rupees(sale.taxAmount)}</Text></View>
          ) : null}
          {sale.shippingAmount > 0 ? (
            <View style={s.totalRow}><Text style={{ color: '#6b7280' }}>Shipping</Text><Text>{rupees(sale.shippingAmount)}</Text></View>
          ) : null}
          {(sale.gst || []).length > 0 ? (
            <View style={s.totalRow}><Text style={{ color: '#6b7280' }}>Taxable value</Text><Text>{rupees(sale.gst.reduce((a, g) => a + g.taxable, 0))}</Text></View>
          ) : null}
          {(sale.gst || []).flatMap(g => [
            g.cgst > 0 ? <View style={s.totalRow} key={`c${g.rateBps}`}><Text style={{ color: '#6b7280' }}>CGST {g.rateBps / 200}%</Text><Text>{rupees(g.cgst)}</Text></View> : null,
            g.sgst > 0 ? <View style={s.totalRow} key={`s${g.rateBps}`}><Text style={{ color: '#6b7280' }}>SGST {g.rateBps / 200}%</Text><Text>{rupees(g.sgst)}</Text></View> : null,
            g.igst > 0 ? <View style={s.totalRow} key={`i${g.rateBps}`}><Text style={{ color: '#6b7280' }}>IGST {g.rateBps / 100}%</Text><Text>{rupees(g.igst)}</Text></View> : null
          ])}
          {sale.roundOff ? (
            <View style={s.totalRow}><Text style={{ color: '#6b7280' }}>Round off</Text><Text>{sale.roundOff > 0 ? '+' : '-'}{rupees(Math.abs(sale.roundOff))}</Text></View>
          ) : null}
          <View style={s.grandRow}>
            <Text style={s.grand}>Total</Text>
            <Text style={s.grand}>{rupees(sale.total)}</Text>
          </View>
          {payments.map(p => (
            <View style={s.totalRow} key={p.id}>
              <Text style={{ color: '#6b7280' }}>{p.kind === 'REFUND' ? 'Paid back by' : 'Paid by'} {METHOD[p.method] || p.method}</Text>
              <Text>{p.kind === 'REFUND' ? `-${rupees(p.amount)}` : rupees(p.amount)}</Text>
            </View>
          ))}
          {change > 0 ? (
            <View style={s.totalRow}><Text style={{ color: '#6b7280' }}>Change given</Text><Text>{rupees(change)}</Text></View>
          ) : null}
          {refunds.map(p => (
            <View style={s.totalRow} key={p.id}>
              <Text style={{ color: '#6b7280' }}>Paid back on a return, by {METHOD[p.method] || p.method}</Text>
              <Text>-{rupees(p.amount)}</Text>
            </View>
          ))}
          {sale.payment?.writtenOff > 0 ? (
            <View style={s.totalRow}><Text style={{ color: '#6b7280' }}>Written off</Text><Text>{rupees(sale.payment.writtenOff)}</Text></View>
          ) : null}
          {sale.payment?.due > 0 ? (
            <View style={s.totalRow}><Text style={{ fontFamily: 'Helvetica-Bold' }}>Still to pay</Text><Text style={{ fontFamily: 'Helvetica-Bold' }}>{rupees(sale.payment.due)}</Text></View>
          ) : null}
        </View>

        <Text style={{ marginTop: 18, fontSize: 9, color: '#6b7280' }}>
          {!(sale.taxAmount > 0) ? 'Prices include GST. ' : ''}{sale.shop?.receiptFooter || ''}
        </Text>
        <Text style={{ marginTop: 6, fontSize: 10 }}>Thank you!</Text>

        {heading === 'BILL OF SUPPLY' ? (
          <Text style={{ fontSize: 9, color: '#374151', marginTop: 10 }}>Composition taxable person, not eligible to collect tax on supplies.</Text>
        ) : null}
        <LetterheadFooter shop={shop} label={`${heading === 'BILL' ? 'Bill' : heading === 'TAX INVOICE' ? 'Tax invoice' : 'Bill of supply'} ${sale.orderNumber}`} />
      </Page>
    </Document>
  );
};

export default BillPDF;
