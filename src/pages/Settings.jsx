import Dropdown from '../components/Dropdown';
import CouriersPanel from '../components/shipping/CouriersPanel';
import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Tag, Palette, Scissors, Layers, Hexagon, Grid, ShoppingBag, Store, Users, Key, Shield, MapPin, LifeBuoy, BookOpen, Globe, MessageCircle, Gift, Undo2, CreditCard, Monitor, ArrowLeft, Truck, BellRing } from 'lucide-react';
import CatalogManager from '../components/CatalogManager';
import StockLocationsPage from './settings/StockLocationsPage';
import DayBook from './DayBook';
import StorefrontManager from '../components/StorefrontManager';
import GeneralInfoPanel from '../components/GeneralInfoPanel';
import ServicesPanel from '../components/ServicesPanel';
import SupportPanel from '../components/SupportPanel';
import TeamManager from '../components/TeamManager';
import RoleManager from '../components/RoleManager';
import WhatsAppSettings from '../components/whatsapp/WhatsAppSettings';
import LoyaltySettings from '../components/loyalty/LoyaltySettings';
import GiftVoucherSettings from '../components/giftVouchers/GiftVoucherSettings';
import OnlineShopSettings from '../components/settings/OnlineShopSettings';
import ShopPayments from '../components/settings/ShopPayments';
import PosTills, { usePosState } from '../components/settings/PosTills';
import SettingsHub, { groupOf } from '../components/settings/SettingsHub';
import ReturnRulesPanel from '../components/sales/ReturnRulesPanel';
import FabricsPanel from '../components/settings/FabricsPanel';
import PageHelp from '../components/common/PageHelp';
import BoutiquePanel, { useBoutiqueLink } from '../components/settings/BoutiquePanel';
import BoxSizesPanel from '../components/logistics/BoxSizesPanel';
import LogisticsSwitch from '../components/logistics/LogisticsSwitch';
import { useLogistics } from '../hooks/useShippingDesk';
import { useFabrics } from '../hooks/useFabrics';
import { holdsEverything } from '../lib/authority';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { LowStockPanel } from '../components/products/LowStock';

const SETTINGS_DOMAINS = [
  { id: 'GENERAL', label: 'Profile and shop details', icon: Store },
  { id: 'CATALOG', label: 'Catalogue', icon: Grid, permission: 'admin:catalog' },
  // Fabrics by the metre (PLAN-fabrics.md): the switch, smallest cut, roll length, quick lengths.
  { id: 'FABRICS', label: 'What you sell', icon: Grid, permission: 'admin:catalog' },
  // When the bell speaks up (10 Dec 2026). Anyone who may change products.
  { id: 'LOW_STOCK', label: 'Low stock warning', icon: BellRing, permission: 'product:update' },
  // The boutique that keeps its items and stock here (PLAN-boutique-sync.md). Owner only: '*' is held by the owner alone.
  { id: 'BOUTIQUE', label: 'Boutique', icon: Store, permission: '*', needsBoutique: true },
  { id: 'LOCATIONS', label: 'Stock locations', icon: MapPin, permission: 'admin:locations' },
  { id: 'DAYBOOK', label: 'Day Book', icon: BookOpen, permission: 'report:financial' },
  { id: 'STOREFRONT', label: 'Connected websites', icon: Globe, permission: 'admin:locations' },
  { id: 'ONLINE_SHOP', label: 'Online shop', icon: Globe, permission: 'admin:online_shop' },
  // Shipping with ScaleEzy Logistics: the shop's own on/off switch (3 Nov), then the box sizes once it
  // is on. Shown whether on or off -- a shop that is off has to be able to find the switch. The id stays
  // COURIERS so older links still land here.
  { id: 'COURIERS', label: 'Shipping', icon: Truck, permission: 'dispatch:create' },
  // Its own place: the shop's Razorpay account, what has been paid online and money back. The
  // server guards all of it with admin:online_shop, so the menu does too.
  { id: 'PAYMENTS', label: 'Payments', icon: CreditCard, permission: 'admin:online_shop' },
  // The till's key. Same guard as Connected websites on the server (admin:locations).
  // Only for a shop with POS: switched on by ScaleEzy from the Platform Console (or a till connected by hand earlier).
  { id: 'POS', label: 'POS (billing counter)', icon: Monitor, permission: 'admin:locations', needsPos: true },
  { id: 'WHATSAPP', label: 'WhatsApp', icon: MessageCircle, permission: 'whatsapp:manage' },
  { id: 'LOYALTY', label: 'Loyalty points', icon: Gift, permission: 'loyalty:manage' },
  { id: 'GIFT_VOUCHERS', label: 'Gift vouchers', icon: Gift, permission: 'voucher:view' },
  { id: 'RETURNS', label: 'Returns and exchanges', icon: Undo2, permission: 'return:complete' },
  { id: 'SERVICES', label: 'APIs and services', icon: Key, permission: 'admin:users' },
  { id: 'USERS', label: 'Team members', icon: Users, permission: 'admin:users' },
  { id: 'ROLES', label: 'Roles and permissions', icon: Shield, permission: 'admin:users' },
  { id: 'SUPPORT', label: 'Help and support', icon: LifeBuoy },
  // BILLING and API were shipped as navigable tabs whose only content was "This section is
  // under construction", which reads to a paying customer as an unfinished product. Neither
  // has an implementation behind it, and billing belongs to the platform tier rather than
  // this module, so the entries are withdrawn until there is something real to show --
  // restore them here alongside a body in the switch below.
];

/**
 * Domains that have a body rendered below. The "under construction" card shows for anything
 * listed above but not here.
 *
 * It is a set rather than the chain of `activeDomain !== 'X' && ...` it replaces, because that
 * chain had to be extended by hand every time a domain gained content -- and when Day Book was
 * added it was not, so the page rendered the day book AND the placeholder underneath it.
 */
const IMPLEMENTED_DOMAINS = new Set(['GENERAL', 'CATALOG', 'FABRICS', 'LOW_STOCK', 'BOUTIQUE', 'LOCATIONS', 'DAYBOOK', 'STOREFRONT', 'ONLINE_SHOP', 'PAYMENTS', 'POS', 'WHATSAPP', 'LOYALTY', 'GIFT_VOUCHERS', 'COURIERS', 'RETURNS', 'SERVICES', 'USERS', 'ROLES', 'SUPPORT']);

const CATALOG_TABS = [
  { id: 'SIZE', label: 'Sizes', icon: Scissors, description: 'Manage available sizes across your products' },
  { id: 'COLOR', label: 'Colours', icon: Palette, description: 'Define the colour palette used in your boutique' },
  { id: 'DRESS_TYPE', label: 'Dress types', icon: Tag, description: 'Manage dress styles (e.g., Saree, Gown)' },
  // Named as Add product asks (30 Nov 2026): "Fabric" and "Craft / work", not "Materials" and "Design types".
  { id: 'MATERIAL', label: 'Fabrics', icon: Layers, description: 'The fabrics you sell (Pure silk, Cotton...): Fabric on a product' },
  { id: 'DESIGN_TYPE', label: 'Craft / work', icon: Hexagon, description: 'The work on a piece (Zari, Embroidery...): Craft / work on a product' },
  { id: 'OCCASION', label: 'Occasions', icon: Tag, description: 'What a piece is for (Wedding, Festive...): a product can have several' },
  { id: 'WEAVE', label: 'Saree types', icon: Layers, description: 'The saree names buyers ask for (Kanchipuram, Banarasi, Gadwal...). Not fabric, not work' },
  { id: 'PATTERN', label: 'Patterns', icon: Hexagon, description: 'Floral, Paisley, Butta, Checks...' },
  { id: 'BORDER', label: 'Borders', icon: Grid, description: 'Saree borders (Zari, Temple, Contrast...)' },
  { id: 'BLOUSE', label: 'Blouse', icon: Tag, description: 'Whether a saree comes with a blouse piece or a stitched blouse' },
  { id: 'CATEGORY', label: 'Categories', icon: Grid, description: 'High-level product categories (e.g., WOMEN)' },
  { id: 'PRODUCT_TYPE', label: 'Product types', icon: ShoppingBag, description: 'Types of products (e.g., READY_TO_WEAR)' },
  // Fabric details (16 Dec 2026): only for a shop that sells fabric. Ready-made words come filled in; add your own,
  // rename any, disable the ones you never use.
  { id: 'KIND_TYPE', label: 'Kind types', icon: Layers, description: 'The sort of each kind: a Border is Temple, Korvai, Ganga-Jamuna...; a Dori is Latkan, Potli...', fabricOnly: true },
  { id: 'WEAVING', label: 'Weaving', icon: Grid, description: 'How it is woven: Handloom, Powerloom, Korvai, Ikat, Jamdani...', fabricOnly: true },
  { id: 'BORDER_WIDTH', label: 'Border widths', icon: Grid, description: 'Thin, medium or broad border', fabricOnly: true },
  { id: 'PALLU', label: 'Pallu', icon: Hexagon, description: 'Rich, running, contrast, self or zari pallu', fabricOnly: true },
  { id: 'ZARI', label: 'Zari', icon: Hexagon, description: 'Pure, tested, half-fine or imitation zari', fabricOnly: true },
  { id: 'ZARI_COLOUR', label: 'Zari colours', icon: Palette, description: 'Gold, silver, copper, antique', fabricOnly: true },
];

/** The Catalogue page's column: the lists in three groups (the Settings home links to each group's first list). */
const CATALOG_GROUPS = [
  { label: 'Sizes and colours', ids: ['SIZE', 'COLOR'] },
  { label: 'Describing products', ids: ['DRESS_TYPE', 'MATERIAL', 'DESIGN_TYPE', 'OCCASION', 'WEAVE', 'PATTERN', 'BORDER', 'BLOUSE'] },
  { label: 'Categories', ids: ['CATEGORY', 'PRODUCT_TYPE'] },
  { label: 'Fabric details', ids: ['KIND_TYPE', 'WEAVING', 'BORDER_WIDTH', 'PALLU', 'ZARI', 'ZARI_COLOUR'], fabricOnly: true }
];

export default function Settings() {
  const { user } = useAuth();
  const { can } = usePermission();
  /*
   * The address is the state. No ?section → the front page (SettingsHub: profile, then cards of
   * links). ?section=X → that section alone, full width, with a way back. ?part=Y → the element
   * inside it to scroll to (or, for the catalogue, the tab to open). Links from elsewhere
   * (?section=WHATSAPP from the Send buttons, Online shop ↔ Payments) work unchanged, and the
   * browser's Back button walks back to the cards, because every move is a real navigation.
   *
   * Only a section this person's role can use; anything else shows the front page. GENERAL and
   * SUPPORT carry no permission: they hold a person's own profile and password, so everybody
   * keeps somewhere to be.
   */
  const [searchParams, setSearchParams] = useSearchParams();
  const asked = searchParams.get('section');
  const part = searchParams.get('part');
  const logistics = useLogistics(can('dispatch:create'));
  // The Boutique section is there only for a shop that uses the ScaleEzy Boutique (turned on by ScaleEzy).
  const boutiqueLink = useBoutiqueLink(can('*'));
  // The POS section likewise: nothing about POS shows until ScaleEzy switches it on for the shop (25 Nov 2026).
  const posState = usePosState(can('admin:locations'));
  const canOpen = (id) => { const d = SETTINGS_DOMAINS.find(x => x.id === id); return !!d && can(d.permission) && (!d.needsLogistics || logistics.data?.on === true) && (!d.needsBoutique || boutiqueLink.data?.linked === true) && (!d.needsPos || posState.data?.show === true); };
  const activeDomain = asked && canOpen(asked) ? asked : null;
  const open = (section, nextPart) => setSearchParams(nextPart ? { section, part: nextPart } : { section });
  const back = () => setSearchParams({});

  // The fabric lists show only when the shop sells fabric (16 Dec 2026).
  const { data: fabricSettings } = useFabrics();
  const sellsFabric = fabricSettings?.fabricsOn === true;
  const catalogTabs = CATALOG_TABS.filter(t => !t.fabricOnly || sellsFabric);
  const catalogGroups = CATALOG_GROUPS.filter(g => !g.fabricOnly || sellsFabric);
  const activeCatalogTab = activeDomain === 'CATALOG' && catalogTabs.some(t => t.id === part) ? part : 'SIZE';

  // Land on the part asked for. Sections fetch before they draw, so the element may not exist yet:
  // look for it for a few seconds, then stop looking.
  useEffect(() => {
    if (!activeDomain || !part || activeDomain === 'CATALOG') return undefined;
    let tries = 0;
    const timer = setInterval(() => {
      const el = document.getElementById(part);
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); clearInterval(timer); }
      else if (++tries > 25) clearInterval(timer);
    }, 200);
    return () => clearInterval(timer);
  }, [activeDomain, part]);
  const group = activeDomain ? groupOf(activeDomain) : null;
  // "Catalogue / Colours", not "Catalogue / Catalog Configuration".
  const domainLabel = activeDomain === 'CATALOG'
    ? CATALOG_TABS.find(t => t.id === activeCatalogTab)?.label
    : SETTINGS_DOMAINS.find(d => d.id === activeDomain)?.label;

  const isSuperAdmin = holdsEverything(user);
  // Passwords are set once by a Super Admin/Admin and stay permanent -- nobody edits their
  // own, so Team & Users is the only place a password is ever touched, and only these two
  // roles can reach it (a Super Admin still outranks an Admin there -- see team.service.ts).
  // The permission, not the role name. A shop that composes its own "Floor manager" role with
  // admin:users should reach this screen; a shop that renames ADMIN should not lose it.
  const canManageTeam = isSuperAdmin || (user?.permissions || []).includes('admin:users');

  const activeCatalogInfo = CATALOG_TABS.find(t => t.id === activeCatalogTab);

  return (
    <div className="mobile-no-scroll" style={{ width: '100%', maxWidth: 'none', margin: '0 auto', paddingTop: '24px', flex: 1, height: '100%', display: 'flex', flexDirection: 'column' }}>
      <style>{`
        @media (max-width: 768px) {
          .settings-header { margin-bottom: 16px !important; }
        }
        .settings-crumb { display: inline-flex; align-items: center; gap: 6px; background: none; border: none; padding: 0; font: inherit; font-size: 14px; color: var(--brand-ink); cursor: pointer; }
        .settings-crumb:hover { color: var(--brand-ink); }
        /* Scrolls, without showing a bar for it. */
        .settings-scroll { scrollbar-width: none; -ms-overflow-style: none; }
        .settings-scroll::-webkit-scrollbar { display: none; }
      `}</style>
      {/* The front page needs no heading of its own -- the sidebar already says Settings, and its first
          words are "Your profile". An open section gets the way back instead: Settings / Money /
          Payments. Back is a real navigation, so the browser's own Back button does the same thing. */}
      {activeDomain && (
        <header className="settings-header" style={{ marginBottom: '20px', flexShrink: 0 }}>
          <nav aria-label="Where you are" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '14px', color: 'var(--text-secondary)' }}>
            <button type="button" className="settings-crumb" onClick={back}><ArrowLeft size={16} /> Settings</button>
            {group && <><span aria-hidden="true">/</span><span>{group.label}</span></>}
            <span aria-hidden="true">/</span>
            <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{domainLabel}</span>
          </nav>
        </header>
      )}

      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        {/* Main Content Area */}
        <div className="settings-scroll" style={{ flex: 1, minWidth: 0, overflowY: 'auto', paddingBottom: '96px' }}>

          {!activeDomain && <SettingsHub open={open} canOpen={canOpen} />}

          {activeDomain === 'CATALOG' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              
              {/*
                The lists in one grouped column (30 Nov 2026, owner: "too-long boxes"; option A approved): twelve pills
                in two rows became three short groups. On a phone the column is one "Choose a list" picker.
              */}
              <style>{`
                .cat-layout { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 20px; align-items: start; }
                .cat-nav { background: var(--bg-card); border: 1px solid var(--border-light); border-radius: 16px; padding: 12px; position: sticky; top: 0; }
                .cat-group { margin: 10px 8px 4px; font-size: 12px; font-weight: 600; color: var(--text-secondary); text-align: left; }
                .cat-nav > div:first-child .cat-group { margin-top: 2px; }
                .cat-nav > div + div { margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--border-light); }
                .cat-item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: none; border-radius: 8px; background: transparent;
                  color: var(--text-primary); font: inherit; font-size: 14px; cursor: pointer; text-align: left; }
                .cat-item:hover { background: var(--bg-hover); }
                .cat-item[aria-current="page"] { background: var(--brand-solid); color: var(--brand-on-solid); font-weight: 600; }
                .cat-item:focus-visible { outline: 2px solid var(--accent-primary); outline-offset: 1px; }
                .cat-pick { display: none; }
                @media (max-width: 760px) {
                  .cat-layout { grid-template-columns: minmax(0, 1fr); gap: 12px; }
                  .cat-nav { display: none; }
                  .cat-pick { display: block; }
                }
              `}</style>
              <div className="cat-layout">
                <nav className="cat-nav" aria-label="Catalogue lists">
                  {catalogGroups.map(g => (
                    <div key={g.label}>
                      <p className="cat-group">{g.label}</p>
                      {g.ids.map(id => {
                        const tab = catalogTabs.find(t => t.id === id);
                        if (!tab) return null;
                        const Icon = tab.icon;
                        return (
                          <button key={id} type="button" className="cat-item" aria-current={activeCatalogTab === id ? 'page' : undefined}
                            onClick={() => open('CATALOG', id)}>
                            <Icon size={16} aria-hidden="true" /> {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </nav>
                <div className="cat-pick">
                  <label className="input-label">Choose a list</label>
                  <Dropdown value={activeCatalogTab} onChange={(id) => id && open('CATALOG', id)}
                    options={catalogGroups.flatMap(g => g.ids).map(id => ({ value: id, label: catalogTabs.find(t => t.id === id)?.label ?? id }))} />
                </div>
                <div style={{ minWidth: 0 }}>
                {/* Catalog Manager Instance */}
                <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
                  <div style={{ marginBottom: '24px' }}>
                    <div className="page-title-row" style={{ marginBottom: '8px' }}>
                      <h2 style={{ fontSize: '24px', color: 'var(--text-primary)', margin: 0 }}>{activeCatalogInfo?.label}</h2>
                      <PageHelp id="settings-catalog" />
                    </div>
                    <p style={{ color: 'var(--text-secondary)' }}>{activeCatalogInfo?.description}</p>
                  </div>
                
                  <CatalogManager type={activeCatalogTab} />
                </div>
                </div>
              </div>

            </div>
          )}

          {activeDomain === 'GENERAL' && <GeneralInfoPanel />}

          {activeDomain === 'LOCATIONS' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
               <StockLocationsPage />
            </div>
          )}

          {/* The day book brings its own panels and its own scrolling, so unlike the sections
              above it is not wrapped in a card -- doing so would box a full page inside a box. */}
          {activeDomain === 'DAYBOOK' && <DayBook />}

          {activeDomain === 'STOREFRONT' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <StorefrontManager />
            </div>
          )}

          {activeDomain === 'WHATSAPP' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <div style={{ marginBottom: '20px' }}>
                <div className="page-title-row" style={{ marginBottom: '8px' }}>
                  <h2 style={{ fontSize: '24px', color: 'var(--text-primary)', margin: 0 }}>WhatsApp</h2>
                  <PageHelp id="settings-whatsapp" />
                </div>
              </div>
              <WhatsAppSettings />
            </div>
          )}

          {activeDomain === 'RETURNS' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <ReturnRulesPanel />
            </div>
          )}

          {activeDomain === 'ONLINE_SHOP' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <OnlineShopSettings />
            </div>
          )}

          {activeDomain === 'PAYMENTS' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <ShopPayments />
            </div>
          )}

          {activeDomain === 'POS' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <PosTills />
            </div>
          )}

          {activeDomain === 'COURIERS' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <LogisticsSwitch />
              {/* On Logistics: box sizes for packing. Off (9 Dec): the shop's own couriers, used when it ships an order itself. */}
              {logistics.data?.on === true ? <BoxSizesPanel /> : logistics.isSuccess ? <CouriersPanel /> : null}
            </div>
          )}

          {activeDomain === 'FABRICS' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <FabricsPanel />
            </div>
          )}

          {activeDomain === 'LOW_STOCK' && (
            <div className="lows-card"><LowStockPanel /></div>
          )}

          {activeDomain === 'BOUTIQUE' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <BoutiquePanel />
            </div>
          )}

          {activeDomain === 'GIFT_VOUCHERS' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <GiftVoucherSettings />
            </div>
          )}

          {activeDomain === 'LOYALTY' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <LoyaltySettings />
            </div>
          )}

          {activeDomain === 'SERVICES' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <ServicesPanel />
            </div>
          )}

          {activeDomain === 'USERS' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <div style={{ marginBottom: '24px' }}>
                <div className="page-title-row" style={{ marginBottom: '8px' }}>
                  <h2 style={{ fontSize: '24px', color: 'var(--text-primary)', margin: 0 }}>Team members</h2>
                  <PageHelp id="settings-team" />
                </div>
              </div>
              {canManageTeam ? (
                <TeamManager />
              ) : (
                <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-secondary)' }}>
                  <Shield size={32} style={{ opacity: 0.4, margin: '0 auto 12px' }} />
                  <p>Only a Super Admin or Admin can manage team members and roles.</p>
                </div>
              )}
            </div>
          )}

          {activeDomain === 'ROLES' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              {canManageTeam ? (
                <RoleManager />
              ) : (
                <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-secondary)' }}>
                  <Shield size={32} style={{ opacity: 0.4, margin: '0 auto 12px' }} />
                  <p>You need permission to manage the team before you can change what roles can do.</p>
                </div>
              )}
            </div>
          )}

          {activeDomain === 'SUPPORT' && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '32px' }}>
              <div style={{ marginBottom: '24px' }}>
                <div className="page-title-row" style={{ marginBottom: '8px' }}>
                  <h2 style={{ fontSize: '24px', color: 'var(--text-primary)', margin: 0 }}>Help and support</h2>
                  <PageHelp id="settings-support" />
                </div>
              </div>
              <SupportPanel />
            </div>
          )}

          {activeDomain && !IMPLEMENTED_DOMAINS.has(activeDomain) && (
            <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '48px', textAlign: 'center' }}>
              <div style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>
                {(() => {
                  const Icon = SETTINGS_DOMAINS.find(d => d.id === activeDomain)?.icon;
                  return Icon ? <Icon size={48} opacity={0.5} /> : null;
                })()}
              </div>
              <h2 style={{ fontSize: '24px', marginBottom: '8px', color: 'var(--text-primary)' }}>
                {SETTINGS_DOMAINS.find(d => d.id === activeDomain)?.label}
              </h2>
              <p style={{ color: 'var(--text-secondary)' }}>
                This section is under construction. Future configuration options will be available here.
              </p>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
