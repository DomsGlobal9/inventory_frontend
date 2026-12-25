import React, { useState, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useSalesOrderDetails, useConfirmOrder, useCancelOrder } from '../../hooks/useSalesOrders';
import { useCreateDispatch } from '../../hooks/useDispatches';
import { ArrowLeft, Loader2, CheckCircle, XCircle, Truck, Printer, Undo2, Package, FileText } from 'lucide-react';
import { usePermission, canTakeReturn } from '../../hooks/usePermission';
/*
 * Exact throughout this page, not rounded.
 *
 * formatINR rounds to whole rupees, which is right on a dashboard. It is wrong on an order,
 * where the numbers have to add up in front of somebody: a line of 150 less 72.50 rendered as
 * 150, 72.50 and 78 does not, and a grand total shown as 418 on an order worth 417.50 is a
 * misstatement of what a customer pays. formatINRExact still prints whole rupees when the
 * amount IS whole, so an ordinary order looks exactly as it did.
 */
import { formatINRExact } from '../../utils/formatUtils';
import { qtyShown, isMeasured, pricePerUnit, unitOf, toBase, fromBase } from '../../lib/units';

import PageLoader from '../../components/PageLoader';
import ConfirmModal from '../../components/ConfirmModal';
import toast from 'react-hot-toast';
import { ShelvesUsed, PickThisOrder } from '../../components/shelves/ShelfLinks';
import { ORDER_STATUS, SHOWN_STATUS, shownStatusOf, StatusPill } from '../../components/sales/labels';
import { useDialog } from '../../hooks/useDialog';
import WhatsAppSendButton from '../../components/whatsapp/WhatsAppSendButton';
import RecordPaymentModal from '../../components/sales/RecordPaymentModal';
import { useLogistics } from '../../hooks/useShippingDesk';
import Parcels from '../../components/shipping/Parcels';
import OrderAddressCard, { AddressPicker } from '../../components/shipping/OrderAddress';
import ShipHow, { courierForDispatch } from '../../components/shipping/ShipHow';
import ShopifyUpdates from '../../components/shipping/ShopifyUpdates';
import UndoPaymentModal from '../../components/sales/UndoPaymentModal';
import { useAuth } from '../../context/AuthContext';
import { holdsEverything } from '../../lib/authority';
import { buildWhatsAppUrl } from '../../utils/whatsappUtils';
import { api } from '../../lib/api';
import BillPDF from '../../components/BillPDF';
import { makePdf, downloadPdf } from '../../components/pdf/downloadPdf';
import { logoAsPng } from '../../components/pdf/pdfLogo';
import { useGoBack } from '../../hooks/useGoBack';
import NotHere from '../../components/common/NotHere';
import UpiCheck from '../../components/sales/UpiCheck';
import PageHelp from '../../components/common/PageHelp';
import { dateShown } from '../../lib/dates.js';

export default function SalesOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const goBack = useGoBack('/orders');
  const { can } = usePermission();
  const { data: order, isLoading, error, refetch } = useSalesOrderDetails(id);
  /*
   * The lines are a table only when the table really fits its box; otherwise cards (24 Oct).
   *
   * A screen-width rule cut the TOTAL column off on laptops: how wide the table must be depends on the
   * side menu, the Discount column and how long the product names are (530 to 810 px measured). So the
   * table, while shown, is measured at its narrowest (before the screen is painted) and that width kept;
   * the box's own width is compared with it whenever the box changes size.
   */
  const linesBoxRef = useRef(null);
  const linesTableRef = useRef(null);
  const linesNeed = useRef(0);
  const [linesFit, setLinesFit] = useState(true);
  // A big order shows its first lines and a button for the rest, so Parcels stays near the top (24 Oct).
  const [allLines, setAllLines] = useState(false);
  useLayoutEffect(() => {
    const box = linesBoxRef.current, table = linesTableRef.current;
    if (!linesFit || !box || !table) return;
    const { width, minWidth } = table.style;
    table.style.width = '1px'; table.style.minWidth = '0';
    linesNeed.current = table.scrollWidth;
    table.style.width = width; table.style.minWidth = minWidth;
    if (box.clientWidth < linesNeed.current) setLinesFit(false);
  });
  useLayoutEffect(() => {
    const box = linesBoxRef.current;
    if (!box) return undefined;
    const ro = new ResizeObserver(() => setLinesFit(box.clientWidth >= linesNeed.current));
    ro.observe(box);
    return () => ro.disconnect();
  }, [order]);
  const confirmMutation = useConfirmOrder();
  const cancelMutation = useCancelOrder();
  const dispatchMutation = useCreateDispatch();
  // How it leaves the shop (9 Dec): courier + number, our delivery, or the customer collects; and picking its address.
  const [makingInvoice, setMakingInvoice] = useState(false);   // the invoice PDF being made (18 Dec 2026)
  const [shipHow, setShipHow] = useState({ method: 'COURIER', courierId: null, trackingNumber: '' });
  const [pickingAddress, setPickingAddress] = useState(false);

  const [isDispatching, setIsDispatching] = useState(false);
  const [recording, setRecording] = useState(false);
  const [undoing, setUndoing] = useState(null);
  const { permissions: myPermissions, roles: myRoles } = useAuth();
  // Undo a recorded payment is the account owner's alone (the server checks it too).
  const isOwner = holdsEverything({ permissions: myPermissions, roles: myRoles });
  const [dispatchQuantities, setDispatchQuantities] = useState({});
  // Metres as typed ("2." on the way to "2.5"), per fabric line; the base amount above follows each valid one.
  const [typedMetres, setTypedMetres] = useState({});
  // A shop on ScaleEzy Logistics sends orders out by picking and packing them (28 Oct), not from here.
  const logistics = useLogistics(can('dispatch:create'));
  const onLogistics = logistics.data?.on === true;
  // Which irreversible action is waiting on a yes: 'confirm', 'cancel', or none.
  // One piece of state rather than a boolean each, because the two can never be open at once
  // and a single value cannot drift into a state where both are true.
  const [pendingAction, setPendingAction] = useState(null);
  // Readable in the same tick it is written, unlike state. See handleCreateDispatch.
  const dispatchInFlight = useRef(false);
  // Keyboard and screen-reader behaviour for the Create Dispatch box (see hooks/useDialog). Not
  // closable while the dispatch is being sent, so the answer cannot arrive to a closed box.
  const closeDispatch = () => { if (!dispatchMutation.isPending) setIsDispatching(false); };
  const dispatchDialogRef = useDialog(isDispatching, { onClose: closeDispatch, canClose: !dispatchMutation.isPending });

  if (isLoading) {
    return <PageLoader text="LOADING ORDERS..." />;
  }
  if (!order) return <NotHere what="order" back="/orders" backLabel="Back to orders" error={error} onRetry={refetch} />;

  /**
   * Both of these used to be window.confirm(). Three things were wrong with that: the box is
   * the browser's, so it carries the site's bare hostname and none of this app's design; it
   * freezes the entire tab until answered; and because confirm() is synchronous the mutation
   * fired only after it closed, leaving the user on an unchanged screen with no indication
   * anything had started -- for an action that reserves or releases real stock.
   *
   * ConfirmModal awaits the mutation, so the button says "Working..." while the request is in
   * flight and the dialog stays open if it fails.
   */
  const ACTIONS = {
    confirm: {
      title: 'Confirm this order?',
      message: 'Inventory stock will be reserved against this order and will no longer be available to sell elsewhere.',
      confirmText: 'Confirm order',
      confirmStyle: 'primary',
      run: () => confirmMutation.mutateAsync(id)
    },
    // Once part of an order has gone out it is closed, not cancelled: what went out is a sale and
    // stays in the day book; only what is still held goes back on sale.
    cancel: order?.status === 'PARTIALLY_DISPATCHED' ? {
      title: 'Close the rest of this order?',
      message: 'What was already sent stays a sale. The pieces not sent yet are released back to stock, and the order is closed. This cannot be undone.',
      confirmText: 'Close order',
      confirmStyle: 'danger',
      run: () => cancelMutation.mutateAsync(id)
    } : {
      title: 'Cancel this order?',
      message: 'All stock reserved for this order will be released back into available inventory. This cannot be undone.',
      confirmText: 'Cancel order',
      confirmStyle: 'danger',
      run: () => cancelMutation.mutateAsync(id)
    }
  };
  const action = pendingAction ? ACTIONS[pendingAction] : null;

  // What's left to ship on a line. Every quantity shown on this page used to be the full
  // ordered qty regardless of what had already gone out, so after a partial dispatch the
  // page invited the user to ship the whole order a second time -- and the backend
  // rejected it with "Cannot dispatch N. Only M reserved remaining."
  const remainingQty = (item) => Math.max(0, (item.quantity || 0) - (item.fulfilledQty || 0));
  /*
   * Fabric is kept in centimetres and priced per centimetre (lib/units). Shown as people sell it: "3.50 m" at
   * "₹450 / m". This page printed the stored figures -- "350" at "₹4.50" -- for a 3.5 m cut (17 Dec 2026, the walk).
   */
  const soldByOf = (item) => item.variant?.product?.soldBy;
  const qtyOf = (item, n) => qtyShown(n ?? 0, soldByOf(item));
  const unitPriceOf = (item, stored) => (isMeasured(soldByOf(item))
    ? `${formatINRExact(pricePerUnit(stored, soldByOf(item)))} / ${unitOf(soldByOf(item)).per}`
    : formatINRExact(Number(stored)));

  /*
   * What a line still holds back from sale. The server reads it off the live reservations
   * (heldQty), which is the only thing that knows: ordered-minus-sent guessed per status, and
   * missed that a part-sent order closed short ends DISPATCHED, so its unsent line said
   * "RESERVED 1" for a piece that was already back on sale. The guess stays only for a server
   * too old to send heldQty -- and even then an order that is finished holds nothing.
   */
  const heldQty = (item) => {
    if (item.heldQty !== undefined && item.heldQty !== null) return Number(item.heldQty) || 0;
    return ['CANCELLED', 'DISPATCHED', 'DRAFT'].includes(order.status) ? 0 : remainingQty(item);
  };

  /*
   * Everything taken off one line, from either direction.
   *
   * `lineDiscount` is the line's own markdown -- what the till or the website said it charged.
   * `allocatedDiscount` is its share of a discount typed against the whole order. They are
   * stored apart so that re-editing an order can replace one without disturbing the other, but
   * to somebody reading the order they are simply "what came off this line".
   */
  const discountOf = (item) => Number(item.lineDiscount || 0) + Number(item.allocatedDiscount || 0);

  // The column appears only when there is something to put in it, so an ordinary order looks
  // exactly as it did before any of this existed.
  const anyDiscount = (order.items || []).some(i => discountOf(i) > 0);

  /*
   * WHY the money came off, not only that it did.
   *
   * The line columns can say a saree was sold at 9,600 instead of 12,000. They cannot say
   * whether that was the Deepavali offer or somebody's decision about a marked hem -- and six
   * months later that is the only question anybody asks about a discount.
   *
   * For a MANUAL discount the title IS the reason that was typed at the till. It is required
   * precisely so that it can be read here; a reason collected and never shown may as well not
   * have been collected.
   */
  const DISCOUNT_SOURCES = {
    OFFER:   { label: 'Offer',  colour: 'var(--accent-success)' },
    MANUAL:  { label: 'By hand', colour: 'var(--accent-warning)' },
    SHOPIFY: { label: 'Shopify', colour: 'var(--text-secondary)' }
  };
  const orderDiscounts = order.discounts || [];

  // Everything still to send is filled in: "ship the whole order" is one tap (9 Dec). Fewer for a part shipment.
  const handleOpenDispatch = (method = 'COURIER') => {
    dispatchInFlight.current = false;
    const initialQs = {};
    (order.items || []).forEach(item => {
      initialQs[item.id] = remainingQty(item);
    });
    setDispatchQuantities(initialQs);
    setTypedMetres({});
    setShipHow({ method, courierId: null, trackingNumber: '' });
    setIsDispatching(true);
  };

  const handleCreateDispatch = () => {
    /*
     * One dispatch per press, however fast the pressing is.
     *
     * `disabled={dispatchMutation.isPending}` is React state, and state does not take effect
     * until the next render -- so a double-click sends the request twice. Measured: three clicks
     * produced one 201 and two 400s. The server was right (its Serializable transaction refused
     * the duplicates) but the person saw two red toasts for a dispatch that had in fact worked,
     * and the modal stayed open inviting them to try again.
     *
     * A ref is readable in the tick it is written, which is what this needs.
     */
    if (dispatchInFlight.current) return;
    dispatchInFlight.current = true;

    const itemsToDispatch = [];
    Object.keys(dispatchQuantities).forEach(itemId => {
      const qty = parseInt(dispatchQuantities[itemId]);
      const item = (order.items || []).find(i => i.id === itemId);
      if (qty > 0 && item && qty <= remainingQty(item)) {
        itemsToDispatch.push({ salesOrderItemId: itemId, quantity: qty });
      }
    });

    if (shipHow.method === 'COURIER' && !shipHow.courierId) {
      dispatchInFlight.current = false;
      toast.error('Choose the courier, or pick Our delivery or Collect.');
      return;
    }

    if (itemsToDispatch.length === 0) {
      // Nothing was sent, so the guard has to come back off or the button is dead until the
      // modal is reopened.
      dispatchInFlight.current = false;
      toast.error('Enter a quantity greater than 0 for at least one item.');
      return;
    }

    dispatchMutation.mutate({ salesOrderId: id, items: itemsToDispatch, courier: courierForDispatch(shipHow) }, {
      onSuccess: () => setIsDispatching(false),
      // Released on failure only. After a success the modal closes, and handleOpenDispatch
      // clears it again the next time it is opened.
      onError: () => { dispatchInFlight.current = false; }
    });
  };

  const invoiceable = !order.atCounter && !['SCALEEZY_POS', 'SHOPIFY'].includes(order.sourceSystem) && !['DRAFT', 'CANCELLED'].includes(order.status);
  const invoiceDoc = async () => {
    const sale = (await api.get(`/counter-sales/${order.id}/receipt`)).data;
    return { element: <BillPDF sale={sale} logo={await logoAsPng(sale?.shop?.logoUrl)} />, fileName: `Invoice-${order.orderNumber}.pdf` };
  };
  const downloadInvoice = async () => {
    if (makingInvoice) return;
    setMakingInvoice(true);
    try { const { element, fileName } = await invoiceDoc(); await downloadPdf(element, fileName); }
    catch (err) { toast.error(err?.message || 'The invoice could not be made. Try again.'); }
    finally { setMakingInvoice(false); }
  };

  const LINES_SHOWN = 6;
  const lineCount = order.items?.length ?? 0;
  const shownLines = allLines ? (order.items ?? []) : (order.items ?? []).slice(0, LINES_SHOWN);
  const linesTable = () => (
            <table ref={linesTableRef} className="li-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-hover)' }}>
                  <th style={{ fontWeight: '500', color: 'var(--text-secondary)', fontSize: '13px' }}>SKU</th>
                  <th style={{ fontWeight: '500', color: 'var(--text-secondary)', fontSize: '13px' }}>PRODUCT</th>
                  <th style={{ fontWeight: '500', color: 'var(--text-secondary)', fontSize: '13px', textAlign: 'right' }}>QTY</th>
                  {order.status !== 'DRAFT' && (
                    <>
                      <th style={{ fontWeight: '500', color: 'var(--text-secondary)', fontSize: '13px', textAlign: 'right' }}>RESERVED</th>
                      <th style={{ fontWeight: '500', color: 'var(--text-secondary)', fontSize: '13px', textAlign: 'right' }}>DISPATCHED</th>
                    </>
                  )}
                  <th style={{ fontWeight: '500', color: 'var(--text-secondary)', fontSize: '13px', textAlign: 'right' }}>UNIT PRICE</th>
                  {anyDiscount && (
                    <th style={{ fontWeight: '500', color: 'var(--text-secondary)', fontSize: '13px', textAlign: 'right' }}>DISCOUNT</th>
                  )}
                  <th style={{ fontWeight: '500', color: 'var(--text-secondary)', fontSize: '13px', textAlign: 'right' }}>TOTAL</th>
                </tr>
              </thead>
              <tbody>
                {order.items?.length === 0 ? (
                  <tr><td colSpan={(order.status === 'DRAFT' ? 5 : 7) + (anyDiscount ? 1 : 0)} style={{ padding: '48px', textAlign: 'center', color: 'var(--text-secondary)' }}>No items added yet.</td></tr>
                ) : (
                  shownLines.map(item => {
                    // DISPATCHED is fulfilledQty, which DispatchService maintains. RESERVED is
                    // heldQty, read off the line's live reservations (see heldQty above).
                    return (
                    <tr key={item.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                      {/* The code and the name open the product on its Variants tab with THIS colour and size picked out, the way a
                          barcode scan does (?tab=variants&variant=). Plain product links lost which piece it was (24 Oct). */}
                      <td style={{ fontWeight: '500' }}>
                        {item.variant?.product?.id ? <Link to={`/products/${item.variant.product.id}?tab=variants&variant=${item.variantId}`} style={{ color: 'var(--brand-ink)', textDecoration: 'none', fontWeight: 600 }}>{item.variant?.sku}</Link> : item.variant?.sku}
                      </td>
                      <td>
                        {item.variant?.product?.id ? <Link to={`/products/${item.variant.product.id}?tab=variants&variant=${item.variantId}`} style={{ color: 'var(--brand-ink)', textDecoration: 'none', fontWeight: 600 }}>{item.variant?.product?.title}</Link> : item.variant?.product?.title}
                      </td>
                      <td style={{ textAlign: 'right' }}>{qtyOf(item, item.quantity)}</td>
                      {order.status !== 'DRAFT' && (
                        <>
                          <td style={{ textAlign: 'right', color: 'var(--accent-warning)', fontWeight: '500' }}>
                            {qtyOf(item, heldQty(item))}
                          </td>
                          <td style={{ textAlign: 'right', color: 'var(--accent-success)', fontWeight: '500' }}>
                            {qtyOf(item, item.fulfilledQty || 0)}
                          </td>
                        </>
                      )}
                      {/*
                        * The list price above the net one, whenever they differ.
                        *
                        * The order used to be recorded at list price and discounted only at the
                        * grand total, so one number per line was the whole truth. It is not any
                        * more: a line can be sold for less than it is listed at, and showing only
                        * the net leaves a merchant looking at "₹993" for a saree their catalogue
                        * says is ₹999 with nothing on the screen to explain the difference.
                        */}
                      <td style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>
                        {discountOf(item) > 0 && Number(item.listUnitPrice) !== Number(item.unitPrice) && (
                          <span style={{ textDecoration: 'line-through', opacity: 0.55, marginRight: '8px' }}>
                            {unitPriceOf(item, item.listUnitPrice)}
                          </span>
                        )}
                        {unitPriceOf(item, item.unitPrice)}
                      </td>
                      {anyDiscount && (
                        <td style={{ textAlign: 'right', color: discountOf(item) > 0 ? 'var(--accent-success)' : 'var(--text-secondary)' }}>
                          {discountOf(item) > 0 ? `-${formatINRExact(discountOf(item))}` : '—'}
                        </td>
                      )}
                      <td style={{ textAlign: 'right', fontWeight: '500' }}>{formatINRExact(Number(item.totalPrice))}</td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
  );

  return (
    <div style={{ maxWidth: 'none', margin: '0 auto', paddingTop: '24px', flex: 1, minHeight: 0, overflowY: 'auto', paddingBottom: '64px', width: '100%', display: 'flex', flexDirection: 'column' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '32px', flexWrap: 'wrap' }}>
        <button type="button" aria-label="Back" onClick={goBack} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
          <ArrowLeft size={24} />
        </button>
        <div className="od-title">
          <div className="hiw-tight" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '32px', margin: 0, color: 'var(--text-primary)' }}>Order {order.orderNumber}</h1>
            {shownStatusOf(order) ? <StatusPill map={SHOWN_STATUS} value={shownStatusOf(order)} /> : <StatusPill map={ORDER_STATUS} value={order.status} />}
            <PageHelp id="order" />
          </div>
          <p style={{ margin: '8px 0 0', color: 'var(--text-secondary)' }}>
            {/* From the bill straight to whose bill it is, for anyone allowed to see customers. A deleted
                customer has no page to open, so their name stays plain text. */}
            Customer: {order.customerId && !order.customer?.deletedAt && can('customer:view')
              ? <Link to={`/customers/${order.customerId}`} style={{ color: 'var(--brand-ink)', textDecoration: 'none', fontWeight: 600 }}>{order.customer?.name}</Link>
              : order.customer?.name} | Created: {dateShown(order.createdAt)}
            {order.atCounter && ' | Sold at the counter'}
            {order.location?.name && ` | ${order.location.name}`}
            {order.createdBy?.name && ` | By ${order.createdBy.name}`}
          </p>
        </div>
        {/* A customer bringing something from this bill back: straight to Take a return, bill chosen. */}
        {['DISPATCHED', 'PARTIALLY_DISPATCHED'].includes(order.status) && canTakeReturn(can) && (
          <button className="btn-secondary od-one" onClick={() => navigate(`/returns/new?order=${order.id}`)}
            style={{ marginLeft: order.atCounter ? 0 : 'auto', display: 'inline-flex', alignItems: 'center', gap: '6px', alignSelf: 'flex-start', order: order.atCounter ? 1 : 0 }}>
            <Undo2 size={15} /> Take a return
          </button>
        )}
        {order.atCounter && (
          <div className="od-acts" style={{ marginLeft: 'auto', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <button className="btn-secondary" onClick={() => window.open(`/orders/${order.id}/receipt`, '_blank', 'noopener')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Printer size={15} /> Print receipt
            </button>
            {/* The bill as a PDF, straight to the customer from the shop's WhatsApp -- built from
                the same receipt the printed copy uses. */}
            <WhatsAppSendButton
              kind="BILL"
              id={order.id}
              permission="sales_order:view"
              fileName={`Bill-${order.orderNumber}.pdf`}
              recipientLabel={order.customer?.name}
              buildPdf={async () => {
                const sale = (await api.get(`/counter-sales/${order.id}/receipt`)).data;
                return makePdf(<BillPDF sale={sale} logo={await logoAsPng(sale?.shop?.logoUrl)} />);
              }}
              // The way round it when the shop's number cannot be used -- not linked, or the
              // customer replied STOP: open the shopkeeper's own WhatsApp with the bill's number
              // already typed, the same as the return note page offers.
              fallbackHref={buildWhatsAppUrl(order.customer?.phone,
                `Hello${order.customer?.name ? ` ${order.customer.name}` : ''}, your bill ${order.orderNumber} is ready.`)}
            />
          </div>
        )}
        {/* An online or app-made order's invoice (owner, 18 Dec 2026): the same A4 bill, headed TAX INVOICE when GST was
            charged, with where it was shipped. Shopify sends its own; the POS till prints its own. */}
        {invoiceable && (
          <div className="od-acts" style={{ marginLeft: 'auto', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <button className="btn-secondary" disabled={makingInvoice} onClick={downloadInvoice}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              {makingInvoice ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />} Download invoice
            </button>
            <WhatsAppSendButton
              kind="BILL"
              id={order.id}
              permission="sales_order:view"
              fileName={`Invoice-${order.orderNumber}.pdf`}
              recipientLabel={order.customer?.name}
              buildPdf={async () => { const { element } = await invoiceDoc(); return makePdf(element); }}
              fallbackHref={buildWhatsAppUrl(order.customer?.phone,
                `Hello${order.customer?.name ? ` ${order.customer.name}` : ''}, the invoice for your order ${order.orderNumber} is ready.`)}
            />
          </div>
        )}
      </div>

      {/*
        * mobile-stack-grid, which every other two-column page here already uses and this one
        * never did. Without it the template stays `1fr 350px` on a phone: 350px is wider than
        * the screen, so the 1fr column resolves to nothing and the whole Line Items table is
        * squeezed out of existence -- leaving a page that is just a Summary panel.
        */}
      <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 350px', gap: '32px' }}>
        
        {/*
          * Main Area: Items
          *
          * minWidth: 0 is doing real work. A grid item defaults to `min-width: auto`, which means
          * "never shrink below your content" -- so this column sized itself to the full width of
          * the table (738px) inside a 351px grid on a phone, and the card's `overflow: hidden`
          * quietly cut the rest off. The scroll container below could not scroll because it had
          * been given all the room it asked for; it just had nowhere to put it.
          */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', minWidth: 0 }}>
          <ShelvesUsed orderId={id} />

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '600' }}>Line Items</h3>
            </div>

            {/*
              * The table scrolls sideways inside the card rather than being clipped by it.
              *
              * The card is `overflow: hidden`, so on a phone every column past PRODUCT simply
              * vanished -- quantity, price and total were unreachable, with nothing on screen to
              * suggest there was more. Adding the DISCOUNT column made a page that was already
              * missing its money worse, which is what turned this up.
              *
              * minWidth keeps the columns from crushing into each other before the scroll
              * starts; on a desktop the table is narrower than the card and nothing changes.
              */}
            <div ref={linesBoxRef}>
            {!linesFit ? (
              <div className="li-cards">
                {order.items?.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)' }}>No items added yet.</div>
                  : shownLines.map(item => {
                    const to = item.variant?.product?.id ? `/products/${item.variant.product.id}?tab=variants&variant=${item.variantId}` : null;
                    return (
                      <div key={item.id} className="li-card" data-line={item.variant?.sku}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{to ? <Link to={to} style={{ color: 'var(--brand-ink)', textDecoration: 'none' }}>{item.variant?.product?.title}</Link> : item.variant?.product?.title}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>{item.variant?.sku}</div>
                          </div>
                          <div style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{formatINRExact(Number(item.totalPrice))}</div>
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
                          <span>{qtyOf(item, item.quantity)} × {unitPriceOf(item, item.unitPrice)}</span>
                          {discountOf(item) > 0 && <span style={{ color: 'var(--accent-success)' }}>-{formatINRExact(discountOf(item))} off</span>}
                          {order.status !== 'DRAFT' && <span style={{ color: 'var(--accent-warning)' }}>{qtyOf(item, heldQty(item))} reserved</span>}
                          {order.status !== 'DRAFT' && <span style={{ color: 'var(--accent-success)' }}>{qtyOf(item, item.fulfilledQty || 0)} dispatched</span>}
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : (
            <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
            {linesTable()}
            </div>
            )}
            {lineCount > LINES_SHOWN && (
              <button type="button" className="li-more" aria-expanded={allLines} onClick={() => setAllLines(v => !v)}>
                {allLines ? 'Show fewer lines' : `Show all ${lineCount} lines (${lineCount - LINES_SHOWN} more)`}
              </button>
            )}
            </div>
          </div>

          {/* Each dispatch with its courier, tracking number and delivery, under the lines it carried: the
              wide column had room, while the right one had grown into a long scroll (24 Oct). None for a
              till or counter bill. */}
          {!order.atCounter && order.sourceSystem !== 'SCALEEZY_POS' && <OrderAddressCard order={order} />}
          {!order.atCounter && order.sourceSystem !== 'SCALEEZY_POS' && <Parcels order={order} />}
          {/* A Shopify order: what the store has been told (shipped, delivered, paid) and anything to do. */}
          {order.sourceSystem === 'SHOPIFY' && <ShopifyUpdates order={order} canRetry={can('sales_order:update')} />}
        </div>

        {/* Right Sidebar: Summary */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="card" style={{ padding: '24px' }}>
            <h3 style={{ margin: '0 0 24px', fontSize: '18px', fontWeight: '600' }}>Summary</h3>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px', color: 'var(--text-secondary)' }}>
              <span>Subtotal ({order.items?.length} {order.items?.length === 1 ? 'item' : 'items'})</span>
              <span>{formatINRExact(Number(order.subtotal))}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: orderDiscounts.length > 0 ? '8px' : '12px', color: 'var(--text-secondary)' }}>
              <span>Discount</span>
              <span>-{formatINRExact(Number(order.discountAmount))}</span>
            </div>

            {/*
              * Shown only when the order actually carries these rows. An order taken before this
              * existed, or one ingested without a breakdown, looks exactly as it always did
              * rather than growing an empty heading.
              */}
            {orderDiscounts.length > 0 && (
              <div style={{ margin: '0 0 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {orderDiscounts.map(discount => {
                  const source = DISCOUNT_SOURCES[discount.source] || DISCOUNT_SOURCES.OFFER;
                  return (
                    <div
                      key={discount.id}
                      style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                        gap: '12px', fontSize: '12px', color: 'var(--text-secondary)'
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'baseline', gap: '6px', minWidth: 0 }}>
                        <span style={{
                          flexShrink: 0, fontSize: '10px', fontWeight: '600', letterSpacing: '0.04em',
                          textTransform: 'uppercase', color: source.colour,
                          border: `1px solid ${source.colour}`, borderRadius: '4px', padding: '1px 5px'
                        }}>
                          {source.label}
                        </span>
                        {/*
                          * Truncated rather than wrapped, with the whole thing on hover. A reason
                          * typed at a counter can be a sentence, and letting it push the amount
                          * off the panel would hide the number this row exists to explain.
                          */}
                        <span
                          title={discount.title}
                          style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        >
                          {discount.title}
                        </span>
                      </span>
                      <span style={{ flexShrink: 0 }}>-{formatINRExact(Number(discount.amount))}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {/*
              "Included", not "+", because these prices already contain the tax.
              A plus sign makes the column claim Subtotal + Tax = Grand Total, and on an
              inclusive bill it does not: 6,000 + 285.71 was shown above a grand total of
              6,000. An owner can live with a figure they have to think about; they cannot
              live with three numbers on one screen that do not add up.
            */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px', color: 'var(--text-secondary)' }}>
              <span>Tax {Number(order.taxAmount) > 0 ? '(included)' : ''}</span>
              <span>{formatINRExact(Number(order.taxAmount))}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '24px', color: 'var(--text-secondary)' }}>
              <span>Shipping</span>
              <span>+{formatINRExact(Number(order.shippingAmount))}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '16px', borderTop: '1px solid var(--border-light)', fontWeight: '600', fontSize: '18px' }}>
              <span>Grand Total</span>
              <span>{formatINRExact(Number(order.total))}</span>
            </div>

            {order.status === 'DRAFT' && (
              <div style={{ marginTop: '32px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {can('sales_order:confirm') && (
                  <button
                    className="btn-primary"
                    style={{ width: '100%', padding: '12px', fontSize: '15px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
                    onClick={(() => setPendingAction('confirm'))}
                    disabled={confirmMutation.isPending || order.items?.length === 0}
                  >
                    {confirmMutation.isPending ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle size={18} />}
                    Confirm Order
                  </button>
                )}
                <p style={{ margin: '8px 0 0', fontSize: '12px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Confirming will reserve stock in the warehouse.
                </p>
              </div>
            )}

            {(order.status === 'CONFIRMED' || order.status === 'PARTIALLY_DISPATCHED') && (
              <div style={{ marginTop: '32px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {can('dispatch:create') && onLogistics && (
                  can('shelf:putaway') ? (
                    <Link to={`/shelves/pick?order=${order.id}&loc=${order.locationId}`} className="btn-primary"
                      style={{ width: '100%', padding: '12px', fontSize: '15px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', textDecoration: 'none', fontWeight: 600 }}>
                      <Package size={18} /> Pick and pack
                    </Link>
                  ) : (
                    <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center' }}>This shop ships with ScaleEzy Logistics: the order is picked and packed from Shelves → Pick. Ask for the shelf work permission to do it.</p>
                  )
                )}
                {can('dispatch:create') && !onLogistics && logistics.isSuccess && (
                  <button
                    className="btn-primary"
                    style={{ width: '100%', padding: '12px', fontSize: '15px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
                    onClick={() => handleOpenDispatch('COURIER')}
                  >
                    <Truck size={18} />
                    Ship this order
                  </button>
                )}
                {/* Also with Logistics on (9 Dec): a customer collecting at the shop sends nothing, so Logistics has no part. */}
                {can('dispatch:create') && logistics.isSuccess && (
                  <button type="button" className="btn-secondary" style={{ width: '100%', padding: '12px', fontSize: '15px' }} onClick={() => handleOpenDispatch('PICKUP')}>
                    Customer will collect
                  </button>
                )}
                {/* An online order: pick it off the shelves from here (only where the store uses shelves). */}
                {!onLogistics && <PickThisOrder order={order} />}
                {can('sales_order:cancel') && (
                  <button
                    className="btn-secondary"
                    style={{ width: '100%', padding: '12px', fontSize: '15px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', color: 'var(--accent-danger)', borderColor: 'var(--accent-danger)' }}
                    onClick={(() => setPendingAction('cancel'))}
                    disabled={cancelMutation.isPending}
                  >
                    {cancelMutation.isPending ? <Loader2 size={18} className="animate-spin" /> : <XCircle size={18} />}
                    {order.status === 'PARTIALLY_DISPATCHED' ? 'Close rest of order' : 'Cancel Order'}
                  </button>
                )}
                <p style={{ margin: '8px 0 0', fontSize: '12px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Sending it takes the pieces out of stock and counts the sale.
                </p>
              </div>
            )}
          </div>

          {/* A kept order from the till: when the customer said they would collect, and when they did. */}
          {order.handover === 'KEEP_FOR_CUSTOMER' && (() => {
            const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
            const todayIndia = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
            const late = !order.handedOverAt && order.promisedAt && String(order.promisedAt).slice(0, 10) < todayIndia;
            return (
              <div className="card" style={{ padding: '24px' }} aria-label="Kept for the customer">
                <h3 style={{ margin: '0 0 12px', fontSize: '18px', fontWeight: '600' }}>Kept for the customer</h3>
                <div style={{ display: 'grid', gap: 8, fontSize: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>To collect on</span>
                    <span style={{ fontWeight: 500, color: late ? 'var(--accent-danger)' : undefined }}>{order.promisedAt ? day(order.promisedAt) : 'No date given'}{late ? ' · past this date' : ''}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Handed over</span>
                    <span style={{ fontWeight: 500 }}>{order.handedOverAt ? new Date(order.handedOverAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not yet: still in the shop'}</span>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10 }}>Handing over is done on the POS till; it shows here by itself.</div>
              </div>
            );
          })()}

          {/* Paid by UPI straight to the shop: the payment to check, and Payment received / Not received. */}
          {order.channel === 'ONLINE' && <UpiCheck salesOrderId={order.id} />}

          {/* Money taken for this order, and paid back. Worked out from the rows, never stored twice.
              Also shown when money can still be recorded here (collectBlocked is null): a pay-on-delivery
              order with nothing paid had no Payments box and no way to be marked paid. */}
          {(order.atCounter || order.payments?.length > 0 || order.payment?.writtenOff > 0 || order.collectBlocked === null
            // A till bill still owed with nothing paid yet (a kept order taken without an advance): show what is due.
            || (order.sourceSystem === 'SCALEEZY_POS' && order.payment?.due > 0)) && (
            <div className="card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: '16px', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '600' }}>Payments</h3>
                <span style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: order.payment?.due > 0 ? 'var(--accent-warning)' : order.payment?.status === 'WRITTEN_OFF' ? 'var(--accent-danger)' : 'var(--accent-success)' }}>
                    {order.payment?.due > 0 ? `${formatINRExact(order.payment.due)} due` : order.payment?.status === 'REFUNDED' ? 'Refunded' : order.payment?.status === 'WRITTEN_OFF' ? 'Written off' : 'Paid'}
                  </span>
                  {order.collectBlocked === null && can('sales_order:counter_sale') && (
                    <button type="button" className="btn-primary" onClick={() => setRecording(true)} style={{ padding: '6px 12px', fontSize: 13 }}>Record payment</button>
                  )}
                </span>
              </div>
              {/* Money still due on a till bill is taken on the till; say so where the button would be. */}
              {order.payment?.due > 0 && order.collectBlocked && order.sourceSystem === 'SCALEEZY_POS' && (
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: 8 }}>{order.collectBlocked}</div>
              )}
              {/* Udhaar written off at the POS till: not money, so it is not a payment row. */}
              {order.payment?.writtenOff > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '8px 0', fontSize: '14px' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500, color: 'var(--accent-danger)' }}>Written off{order.writtenOffReason ? <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}> · “{order.writtenOffReason}”</span> : null}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {order.writtenOffAt ? new Date(order.writtenOffAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''}
                      {order.writtenOffBy ? ` · ${order.writtenOffBy}` : ''} · on the POS till, no money received
                    </div>
                  </div>
                  <span style={{ fontWeight: 600, whiteSpace: 'nowrap', color: 'var(--accent-danger)' }}>{formatINRExact(order.payment.writtenOff)}</span>
                </div>
              )}
              {order.payments?.length === 0 ? (
                <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>No payment recorded.</div>
              ) : order.payments.map(p => (
                <div key={p.id} data-payment-row style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '8px 0', borderTop: '1px solid var(--border-light)', fontSize: '14px', color: p.isUndo ? 'var(--accent-danger)' : undefined }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500, textDecoration: p.undone ? 'line-through' : undefined }}>
                      {p.isUndo ? 'Undone · ' : ''}{p.kind === 'REFUND' ? 'Refund · ' : ''}{({ CASH: 'Cash', UPI: 'UPI', CARD: 'Card', POINTS: 'Loyalty points', CREDIT: 'Store credit', VOUCHER: 'Gift voucher', ONLINE: 'Online (Razorpay)', BANK_TRANSFER: 'Bank transfer', CHEQUE: 'Cheque' })[p.method]}
                      {p.reference ? <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}> · {p.isUndo ? `“${p.reference.replace(/^Undone: /, '')}”` : p.reference}</span> : null}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {new Date(p.receivedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                      {p.receivedBy?.name ? ` · ${p.receivedBy.name}` : ''}
                      {Number(p.changeGiven) > 0 ? ` · got ${formatINRExact(Number(p.cashReceived))}, gave back ${formatINRExact(Number(p.changeGiven))}` : ''}
                    </div>
                  </div>
                  <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                    <span style={{ fontWeight: 600, whiteSpace: 'nowrap', textDecoration: p.undone ? 'line-through' : undefined }}>
                      {p.kind === 'REFUND' || Number(p.amount) < 0 ? '-' : ''}{formatINRExact(Math.abs(Number(p.amount)))}
                    </span>
                    {p.undone && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Undone</span>}
                    {p.undoable && isOwner && (
                      <button type="button" onClick={() => setUndoing(p)} style={{ background: 'none', border: 'none', padding: 0, fontSize: 12, color: 'var(--accent-danger)', textDecoration: 'none', fontWeight: 600, cursor: 'pointer' }}>Undo</button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>

      {recording && <RecordPaymentModal order={order} onClose={() => setRecording(false)} />}
      {undoing && <UndoPaymentModal order={order} payment={undoing} onClose={() => setUndoing(null)} />}

      {/* Dispatch Modal */}
      {isDispatching && (
        createPortal(<div
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
          onClick={(e) => { if (e.target === e.currentTarget) closeDispatch(); }}
        >
          <div ref={dispatchDialogRef} role="dialog" aria-modal="true" aria-labelledby="create-dispatch-title" tabIndex={-1}
            className="card" style={{ width: '600px', maxWidth: '90vw', padding: '24px', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto' }}>
            <div className="table-container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 id="create-dispatch-title" style={{ margin: 0, fontSize: '20px' }}>{shipHow.method === 'PICKUP' ? 'Customer collects' : 'Ship this order'} · {order.orderNumber}</h3>
              <button type="button" aria-label="Close" onClick={closeDispatch} style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}>
                <XCircle size={24} color="var(--text-secondary)" />
              </button>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', marginBottom: '24px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-light)' }}>
                  <th style={{ padding: '8px', fontWeight: '500', color: 'var(--text-secondary)', fontSize: '13px' }}>SKU</th>
                  <th style={{ padding: '8px', fontWeight: '500', color: 'var(--text-secondary)', fontSize: '13px', textAlign: 'right' }}>REMAINING</th>
                  <th style={{ padding: '8px', fontWeight: '500', color: 'var(--text-secondary)', fontSize: '13px', textAlign: 'right' }}>DISPATCH NOW</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map(item => (
                  <tr key={item.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                    <td style={{ padding: '12px 8px' }}>{item.variant?.sku}</td>
                    <td style={{ padding: '12px 8px', textAlign: 'right' }}>
                      {qtyOf(item, remainingQty(item))}
                      {item.fulfilledQty > 0 && (
                        <span style={{ color: 'var(--text-secondary)', fontSize: '12px', marginLeft: '6px' }}>
                          ({qtyOf(item, item.fulfilledQty)} already sent)
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'right' }}>
                      {isMeasured(soldByOf(item)) ? (
                        // Fabric: typed in metres ("2.5"), kept in centimetres like the rest of the order.
                        <input
                          type="text" inputMode="decimal"
                          aria-label={`How many metres of ${item.variant?.sku || 'this item'} to send now`}
                          disabled={remainingQty(item) === 0}
                          className="input-field"
                          style={{ width: '80px', textAlign: 'right', padding: '6px' }}
                          value={typedMetres[item.id] ?? (dispatchQuantities[item.id] === undefined || dispatchQuantities[item.id] === '' ? '' : String(fromBase(dispatchQuantities[item.id], soldByOf(item))))}
                          onChange={(e) => {
                            const v = e.target.value;
                            setTypedMetres({ ...typedMetres, [item.id]: v });
                            if (v === '') { setDispatchQuantities({ ...dispatchQuantities, [item.id]: '' }); return; }
                            const base = toBase(v, soldByOf(item));
                            if (base == null) return;   // "2." on the way to "2.5": waits for the next key
                            setDispatchQuantities({ ...dispatchQuantities, [item.id]: Math.min(base, remainingQty(item)) });
                          }}
                        />
                      ) : (
                      <input
                        type="number"
                        aria-label={`How many of ${item.variant?.sku || 'this item'} to send now`}
                        min="0"
                        max={remainingQty(item)}
                        disabled={remainingQty(item) === 0}
                        className="input-field"
                        style={{ width: '80px', textAlign: 'right', padding: '6px' }}
                        value={dispatchQuantities[item.id] !== undefined ? dispatchQuantities[item.id] : ''}
                        onChange={(e) => {
                          const capped = Math.min(Number(e.target.value || 0), remainingQty(item));
                          setDispatchQuantities({ ...dispatchQuantities, [item.id]: e.target.value === '' ? '' : capped });
                        }}
                      />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Who carries it (owner 9 Dec): a courier and its number, the shop's own delivery, or collected here. */}
            {onLogistics
              ? <p className="sh-note">The customer collects it at the shop. Nothing goes to ScaleEzy Logistics, and it counts as delivered when you press the button below.</p>
              : <ShipHow value={shipHow} onChange={setShipHow} customer={{ name: order.customerName || order.customer?.name, phone: order.customerPhone || order.customer?.phone }} />}
            {shipHow.method !== 'PICKUP' && (
              <div className="sh-to">
                <span>To: {(order.shippingAddress || 'no delivery address yet').split('\n').join(', ')}</span>
                {can('sales_order:update') && <button type="button" className="oa-change" onClick={() => setPickingAddress(true)}>Change</button>}
              </div>
            )}
            {pickingAddress && <AddressPicker orderId={order.id} onClose={() => setPickingAddress(false)} />}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button type="button" className="btn-secondary" onClick={closeDispatch}>Cancel</button>
              <button 
                className="btn-primary" 
                onClick={handleCreateDispatch}
                disabled={dispatchMutation.isPending}
                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                {dispatchMutation.isPending && <Loader2 size={16} className="animate-spin" />}
                {shipHow.method === 'PICKUP' ? 'Mark as collected' : 'Mark as sent'}
              </button>
            </div>
          </div>
        </div>, document.body)
      )}

      <ConfirmModal
        isOpen={!!action}
        onClose={() => setPendingAction(null)}
        onConfirm={() => action.run()}
        title={action?.title}
        message={action?.message}
        confirmText={action?.confirmText}
        confirmStyle={action?.confirmStyle}
      />

    </div>
  );
}
