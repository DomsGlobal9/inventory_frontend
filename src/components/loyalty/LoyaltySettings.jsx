import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Gift, MessageCircle, Coins, Wallet, Store } from 'lucide-react';
import { useLoyaltySettings, useSaveLoyaltySettings } from '../../hooks/useLoyalty';
import PageLoader from '../PageLoader';
import TickWarning from '../common/TickWarning';
import { SettingsPage, Section, Row, Switch, NumberBox, SaveBar, useUnsaved } from '../settings/SettingsKit';

/**
 * Settings → Loyalty points: how customers earn and spend points, the birthday gift, and the two WhatsApp messages
 * about points (a week before they lapse, and after a sale). The birthday gift points are given by Inventory; the
 * wishes themselves are not set here.
 *
 * Redesigned 22 Dec 2026 (owner: settings pages "not like an A4 sheet"): one main switch, then short cards of
 * one-line settings, and the one Unsaved changes bar. Every number, switch and warning of the old page is kept.
 * The example line is worked out from what is typed, so an owner sees what "1 point per ₹100, worth ₹1" gives.
 */
export default function LoyaltySettings() {
  const { data, isLoading } = useLoyaltySettings();
  const save = useSaveLoyaltySettings();
  const [f, setF] = useState(null);
  const pageRef = useRef(null);

  useEffect(() => {
    if (data && !f) setF(fromServer(data));
  }, [data, f]);
  const unsaved = useUnsaved(f, setF, 'loyalty settings that are not saved yet');

  if (isLoading || !f) return <PageLoader text="LOADING..." />;
  const set = (k) => (v) => setF(prev => ({ ...prev, [k]: v }));

  const per100 = Number(f.pointsPer100) || 0;
  const value = Number(f.pointValue) || 0;
  const back = per100 * value;   // rupees back per ₹100
  const example = per100 > 0 && value > 0
    ? `A ₹5,000 bill earns ${(50 * per100).toLocaleString('en-IN')} points, worth ₹${(50 * per100 * value).toLocaleString('en-IN')} on a later bill: ${back.toLocaleString('en-IN', { maximumFractionDigits: 2 })}% back.`
    : 'Customers earn nothing until both numbers are above zero.';

  const submit = async () => {
    const paise = Math.round(Number(f.pointValue) * 100);
    try {
      const saved = await save.mutateAsync({
        enabled: f.enabled,
        pointsPer100: Number(f.pointsPer100),
        pointValuePaise: paise,
        minRedeemPoints: Number(f.minRedeemPoints),
        maxRedeemPercent: Number(f.maxRedeemPercent),
        expiryMonths: Number(f.expiryMonths),
        birthdayPoints: Number(f.birthdayPoints),
        notifyAfterSale: f.notifyAfterSale,
        expiryReminder: f.expiryReminder,
        earnAtCounter: f.earnAtCounter,
        earnOnlineShop: f.earnOnlineShop,
        earnShopify: f.earnShopify
      });
      const next = fromServer(saved);
      setF(next); unsaved.markSaved(next);
      toast.success('Saved.');
    } catch (err) { toast.error(err?.message || 'Could not save. Check the numbers.'); }
  };

  return (
    <SettingsPage title="Loyalty points" help="settings-loyalty" intro="Reward customers who come back." dirty={unsaved.dirty} innerRef={pageRef}>
      <Section>
        <Row title="Give loyalty points"
          desc="Customers earn points on what they pay, and use them at the counter to pay part of a later bill. Off unless you switch it on."
          control={<Switch id="l-enabled" on={f.enabled} onChange={set('enabled')} label="Loyalty points" />}>
          {f.enabled ? <TickWarning show style={{ margin: 0 }}>Customers start earning points on every bill; points they spend come off what they pay.</TickWarning> : null}
        </Row>
      </Section>

      {f.enabled && (
        <>
          <Section title="Earning" icon={Coins}>
            <Row title="Points for every ₹100" htmlFor="l-per100" desc="What a customer earns on what they pay."
              control={<NumberBox id="l-per100" value={f.pointsPer100} onChange={set('pointsPer100')} after="points" />} />
            <Row title="One point is worth" htmlFor="l-value" desc="When it is used on a later bill."
              control={<NumberBox id="l-value" value={f.pointValue} onChange={set('pointValue')} before="₹" decimals />}>
              <p className="osx-example">{example}</p>
            </Row>
            <Row title="Birthday gift" htmlFor="l-bpoints" desc="Points on the customer's birthday. 0 means no gift."
              control={<NumberBox id="l-bpoints" value={f.birthdayPoints} onChange={set('birthdayPoints')} after="points" />} />
          </Section>

          <Section title="Spending" icon={Wallet}>
            <Row title="Can use points from" htmlFor="l-min" desc="The fewest points a customer needs before using them."
              control={<NumberBox id="l-min" value={f.minRedeemPoints} onChange={set('minRedeemPoints')} after="points" />} />
            <Row title="Points can pay up to" htmlFor="l-max" desc="Of one bill; the rest is paid as usual."
              control={<NumberBox id="l-max" value={f.maxRedeemPercent} onChange={set('maxRedeemPercent')} after="%" width={72} />} />
            <Row title="Points lapse after" htmlFor="l-expiry" desc="Months with no visit. 0 means they never lapse."
              control={<NumberBox id="l-expiry" value={f.expiryMonths} onChange={set('expiryMonths')} after="months" width={72} />} />
          </Section>

          <Section title="Where customers earn points" icon={Store}
            desc="Points can still be used only at the counter. A cancelled order earns nothing; a returned one takes its points back.">
            <Row title="Counter sales" control={<Switch id="l-earn-counter" on={f.earnAtCounter} onChange={set('earnAtCounter')} label="Counter sales" />} />
            <Row title="Online shop orders" desc="When the order is sent out."
              control={<Switch id="l-earn-shop" on={f.earnOnlineShop} onChange={set('earnOnlineShop')} label="Online shop orders" />} />
            <Row title="Shopify orders" desc="When the order is sent out."
              control={<Switch id="l-earn-shopify" on={f.earnShopify} onChange={set('earnShopify')} label="Shopify orders" />} />
          </Section>
        </>
      )}

      <Section title="Automatic WhatsApp messages" icon={MessageCircle}
        desc={'Sent from your shop\'s own number, from 10 am, only to customers who agreed to offers. Each ends with "Reply STOP".'}>
        {!f.enabled && <div className="osx-row"><div className="osx-row-d" style={{ margin: 0 }}>Switch on loyalty points above to send these.</div></div>}
        {f.enabled && Number(f.expiryMonths) > 0 && (
          <Row title="Remind customers before their points lapse" desc="A week before, so they come back and use them."
            control={<Switch id="l-expiry-r" on={f.expiryReminder} onChange={set('expiryReminder')} label="Remind customers before their points lapse" />}>
            {f.expiryReminder ? <TickWarning show style={{ margin: 0 }}>Customers with points get a WhatsApp message from your shop's number a week before they lapse.</TickWarning> : null}
          </Row>
        )}
        {f.enabled && (
          <Row title="Tell the customer their points after each sale"
            desc={'"Thank you! You earned 30 points. You now have 250." Goes to any customer who has not replied STOP.'}
            control={<Switch id="l-after" on={f.notifyAfterSale} onChange={set('notifyAfterSale')} label="Tell the customer their points after each sale" />}>
            {f.notifyAfterSale ? <TickWarning show style={{ margin: 0 }}>Every sale sends the customer a WhatsApp message from your shop's number.</TickWarning> : null}
          </Row>
        )}
      </Section>

      <SaveBar show={unsaved.dirty} onSave={submit} onDiscard={unsaved.discard} saving={save.isPending} anchorRef={pageRef} saveId="l-save" />
    </SettingsPage>
  );
}

/** The server's settings as the boxes hold them: numbers as typed text, the point's worth in rupees. */
function fromServer(d) {
  const s = (v) => (v == null ? '' : String(v));
  return {
    enabled: !!d.enabled,
    pointsPer100: s(d.pointsPer100), pointValue: String((d.pointValuePaise ?? 0) / 100),
    minRedeemPoints: s(d.minRedeemPoints), maxRedeemPercent: s(d.maxRedeemPercent), expiryMonths: s(d.expiryMonths),
    birthdayPoints: s(d.birthdayPoints),
    notifyAfterSale: !!d.notifyAfterSale, expiryReminder: !!d.expiryReminder,
    earnAtCounter: !!d.earnAtCounter, earnOnlineShop: !!d.earnOnlineShop, earnShopify: !!d.earnShopify
  };
}
