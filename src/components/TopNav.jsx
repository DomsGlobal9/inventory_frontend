import React, { useState, useEffect, useRef } from 'react';
import { Search, Bell, Settings, User, Menu, Loader2, LogOut, CheckCheck, Sun, Moon, Pin, X, HelpCircle, ScanLine } from 'lucide-react';
import { useSuggestions, SuggestList, SS_CSS } from './SearchSuggestions';
import { useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import AppSwitcher from './apps/AppSwitcher';
import { useLocationContext } from '../contexts/LocationContext';
import { useTheme } from '../contexts/ThemeContext';
import { MapPin } from 'lucide-react';
import { useAlerts, useMarkAlertRead, useMarkAllAlertsRead, useTogglePinAlert, useDeleteAlert } from '../hooks/useAlerts';
import Select from './common/Select';
import BarcodeScanner, { scanningSupported } from './BarcodeScanner';
import { usePermission } from '../hooks/usePermission';
import { useShopSetup, OPEN_SETUP_EVENT } from '../hooks/useShopSetup';
import { holdsEverything as ownsShop } from '../lib/authority';
import { AlertTriangle } from 'lucide-react';


/**
 * What each kind of alert is called in the bell, and in what colour.
 *
 * Written down rather than inferred, because the old rule was "OUT_OF_STOCK, else LOW STOCK" --
 * which quietly labelled every new kind of alert as a stock warning. An online order is not a
 * warning at all: nothing is wrong, there is something to do, and doing it is how the shop gets
 * paid. An unknown type falls back to its own name rather than borrowing one.
 */
const ALERT_LABEL = {
  OUT_OF_STOCK: 'OUT OF STOCK',
  LOW_STOCK: 'LOW STOCK',
  ONLINE_ORDER: 'ONLINE SHOP',
  REORDER_REQUIRED: 'REORDER',
  OVERSTOCK: 'OVERSTOCK',
  STOCK_DISCREPANCY: 'COUNT DOES NOT MATCH',
  SYSTEM_ERROR: 'PROBLEM'
};

/**
 * Notices about a product changed or deleted inside Shopify are stored as a count-type alert (a new
 * alert kind would be a database enum value, and adding one broke the bell on 23 September), so
 * they are told apart by the words their title starts with -- the backend's SHOPIFY_NOTICE.
 */
const SHOPIFY_TITLE = /^(Changed|Deleted) in Shopify:/;
const alertLabel = (alert) => (SHOPIFY_TITLE.test(alert?.title ?? '') ? 'SHOPIFY'
  : ALERT_LABEL[alert.type] ?? String(alert.type || 'ALERT').replace(/_/g, ' '));

const ALERT_TONE = {
  OUT_OF_STOCK: 'var(--accent-danger)',
  SYSTEM_ERROR: 'var(--accent-danger)',
  ONLINE_ORDER: 'var(--accent-success, #16a34a)'
};

export default function TopNav({ onMenuClick }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  // "Finish setting up your shop": the owner, until the setup is done and nothing it asks for is missing.
  const ownerHere = !!user && ownsShop(user);
  const { data: shopSetup } = useShopSetup(ownerHere);
  const setupLeft = ownerHere && shopSetup ? (shopSetup.missing?.length ?? 0) : 0;
  // Only until the owner has finished setup once. A detail left blank after that (an address) is theirs to add in
  // Settings; a chip on every page for it read as nagging (15 Nov).
  const showSetupWarning = ownerHere && !!shopSetup && !shopSetup.setupDone;
  const { can } = usePermission();
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  // The phone's search: the bar has no room for a box, so a button opens one over the page.
  const [searchOpen, setSearchOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { locations, currentLocation, setCurrentLocationId } = useLocationContext();
  const route = useLocation();
  const { data: alertData } = useAlerts();
  const markAlertRead = useMarkAlertRead();
  const markAllAlertsRead = useMarkAllAlertsRead();
  const togglePinAlert = useTogglePinAlert();
  const deleteAlert = useDeleteAlert();
  const { theme, toggleTheme } = useTheme();

  const [showNotification, setShowNotification] = useState(false);
  const [isAlertMenuOpen, setIsAlertMenuOpen] = useState(false);
  const prevUnreadCountRef = useRef(0);

  // Close dropdowns when clicking outside
  //
  // The "new alert" popup is included here now, and it matters more than tidiness. That
  // popup hangs 100px BELOW the nav at z-index 50, which on a narrow window lands squarely
  // on top of the page's own action button -- Start Counting, New Audit, whatever the screen
  // leads with. It had no auto-hide by design ("so the notification stands"), so it stood
  // there swallowing every click aimed at the button underneath, indefinitely, with nothing
  // to suggest that was what was happening. Two flows were dead in the water because of it.
  //
  // Standing until read is the right instinct; standing until it blocks the app is not.
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (e.target.closest('.alert-dropdown-container')) return;
      if (isAlertMenuOpen) setIsAlertMenuOpen(false);
      if (showNotification) setShowNotification(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    // A phone does not always send mousedown -- a finger that scrolls the page sends only touch
    // and scroll events -- so on a phone the popup stood over the page's heading however much the
    // person moved. Any touch or scroll outside it now puts it away too.
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    const handleScroll = () => { if (showNotification) setShowNotification(false); };
    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, { capture: true });
    };
  }, [isAlertMenuOpen, showNotification]);

  // And a backstop, for the person who never touches anything. Long enough to read a two-line
  // notice; shorter on a phone, where the popup covers the top of the page rather than a corner of
  // it. The bell keeps its unread badge either way, so nothing is lost when this goes.
  useEffect(() => {
    if (!showNotification) return;
    const onPhone = window.matchMedia?.('(max-width: 900px)').matches;
    const timer = setTimeout(() => setShowNotification(false), onPhone ? 4000 : 8000);
    return () => clearTimeout(timer);
  }, [showNotification]);

  /*
   * Announced once, not on every page.
   *
   * The count this compares against starts at zero whenever the app loads, so with any unread
   * alerts at all the popup came back on every refresh and every sign-in -- for alerts the person
   * had already been told about. The highest count announced is kept for the browser session, and
   * only a count above it is news.
   */
  const ALERT_ANNOUNCED_KEY = 'scaleezy_alerts_announced';
  const announcedCount = () => {
    try { return Number(sessionStorage.getItem(ALERT_ANNOUNCED_KEY)) || 0; } catch { return 0; }
  };

  useEffect(() => {
    // Nothing is known until the alerts have loaded. Reading "no count yet" as zero reset the
    // remembered number on every page load, and the real count arriving a moment later looked new.
    if (alertData?.unreadCount == null) return;
    const currentUnread = alertData.unreadCount;
    // Read alerts lower the count; remember the lower number so the next new one is announced.
    if (currentUnread < announcedCount()) {
      try { sessionStorage.setItem(ALERT_ANNOUNCED_KEY, String(currentUnread)); } catch { /* storage refused */ }
    }
    if (currentUnread > prevUnreadCountRef.current && currentUnread > announcedCount()) {
      try { sessionStorage.setItem(ALERT_ANNOUNCED_KEY, String(currentUnread)); } catch { /* storage refused */ }
      // New alert came in!
      setShowNotification(true);
      
      // Play a subtle notification sound (requires a valid URL or standard web audio)
      try {
        const audio = new Audio('/notification.mp3'); // Assuming standard placement
        // For fallback we can use a quick web audio beep if the file doesn't exist
        const playBeep = () => {
          const ctx = new (window.AudioContext || window.webkitAudioContext)();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.type = 'sine';
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          gain.gain.setValueAtTime(0.1, ctx.currentTime);
          osc.start();
          gain.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + 0.5);
          osc.stop(ctx.currentTime + 0.5);
        };
        audio.play().catch(playBeep);
      } catch(e) {}
      
      // It stands until dismissed, touched or scrolled away from, or a few seconds pass -- see
      // the effects above for why it cannot be allowed to stand indefinitely.
    }
    prevUnreadCountRef.current = currentUnread;
  }, [alertData?.unreadCount]);

  /*
   * One search, three ways in: typed and Enter on a desktop, a hardware scanner typing into the
   * same box, and the phone's camera. They all land here so a scanned barcode behaves identically
   * however it was read.
   */
  const runSearch = async (raw) => {
    const scanned = String(raw ?? '').trim();
    if (!scanned) return;
    {
      setIsSearching(true);
      try {
        const response = await api.get(`/search?q=${encodeURIComponent(scanned)}`);
        const data = response.data;

        // If we found a variant, jump straight to it on the Variants tab
        if (data?.variants?.length > 0) {
          navigate(data.variants[0].url);
          setQuery(''); // Clear so the next scan doesn't concatenate onto this one
          setSearchOpen(false);
        }
        // Else if we found a product, open the product
        else if (data?.products?.length > 0) {
          navigate(data.products[0].url);
          setQuery('');
          setSearchOpen(false);
        }
        // Nothing matched. This used to do absolutely nothing -- the barcode just sat in
        // the box, so a scan of an unknown/mislabelled item was indistinguishable from the
        // scanner not firing at all. The query is deliberately LEFT in place so it can be
        // corrected rather than retyped.
        else {
          toast.error(`Nothing found for "${scanned}". Check the barcode or SKU.`);
        }
        // Note: V2 would show a dropdown for multiple fuzzy results. 
        // For V1 hardware scanner support, jumping to the first exact match is best.
      } catch (error) {
        console.error('Search failed', error);
        toast.error(error?.message || 'Search failed. Please try again.');
      } finally {
        setIsSearching(false);
      }
    }
  };

  /*
   * Suggestions as you type (7 Dec 2026): customers, bills, suppliers, purchase orders and products, half a phone
   * number included. Arrow keys move, Enter opens the one chosen; Enter with none chosen is the scanner's exact search,
   * exactly as before, so a scanned barcode still jumps straight to its piece.
   */
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const sugg = useSuggestions(query, { enabled: suggestOpen });
  const typed = (v) => { setQuery(v); setSuggestOpen(true); setActive(-1); };
  const pick = (to) => { setSuggestOpen(false); setActive(-1); setQuery(''); setSearchOpen(false); navigate(to); };
  const handleSearch = (e) => {
    const n = sugg.items.length;
    if (e.key === 'ArrowDown' && n) { e.preventDefault(); setSuggestOpen(true); setActive(i => (i + 1) % n); return; }
    if (e.key === 'ArrowUp' && n) { e.preventDefault(); setActive(i => (i <= 0 ? n - 1 : i - 1)); return; }
    if (e.key === 'Escape') { setSuggestOpen(false); setActive(-1); return; }
    if (e.key === 'Enter') {
      if (suggestOpen && active >= 0 && sugg.items[active]) { e.preventDefault(); pick(sugg.items[active].url); return; }
      setSuggestOpen(false);
      runSearch(query);
    }
  };
  const comboProps = (listId) => ({
    role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': suggestOpen && sugg.asked,
    'aria-controls': listId, 'aria-activedescendant': active >= 0 ? `${listId}-opt-${active}` : undefined,
    onFocus: () => { if (query.trim()) setSuggestOpen(true); },
    onBlur: () => setSuggestOpen(false)
  });

  /* A scanned code searches at once -- the person is holding a saree, not a keyboard. */
  const onScanned = (code) => { setScanning(false); setQuery(code); runSearch(code); };

  return (
    <nav className="topbar" style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 'clamp(0px, 3vw, 48px)',
      paddingTop: 0,
      paddingBottom: 0,
      height: '80px',
      gap: '12px',
      borderBottom: '1px solid var(--border-light)',
      backgroundColor: 'var(--bg-card)'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, minWidth: 0 }}>
        {/* Mobile Hamburger Menu */}
        <button
          className="btn-icon mobile-only-icon"
          onClick={onMenuClick}
          aria-label="Open menu"
          data-tour="menu-button"
        >
          <Menu size={24} />
        </button>
        <style>{`
          /*
            Shown wherever the sidebar slides instead of staying put, which is now tablets as
            well as phones (see the 1024px block in index.css). The two breakpoints have to
            agree: at 769-1024 this button was hidden while the sidebar was permanent, which
            was consistent -- but the moment the sidebar starts sliding there and this stays
            hidden, a tablet has navigation it cannot open at all.
          */
          .mobile-only-icon { display: none; }
          @media (max-width: 1024px) {
            .mobile-only-icon { display: block; color: var(--text-primary); }
          }
          /* The search box is mobile-hide, so a phone had no way to search or scan at all. This
             button takes its place and opens the same search over the page. */
          .nav-search-btn { display: none; }
          ${SS_CSS}
          @media (max-width: 1180px) {
            .nav-search-btn { display: inline-flex; color: var(--text-primary); }
          }
          /* A tablet held upright has no room for the box as well: it was squeezed to one letter. The button stays. */
          @media (max-width: 1180px) { .nav-search-box { display: none !important; } }
          @media (min-width: 481px) and (max-width: 819px) { .store-pin { display: none; } }
          /* On a phone the store box is squeezed below what its dropdown would take, and the store
             name ran out of the box and under the bell. The pin is decoration; the name is not.
             Light or dark sits in the slide-out menu there (Sidebar.jsx), which leaves the name its room. */
          @media (max-width: 480px) {
            .store-pin { display: none; }
            .store-box { padding: 0 6px !important; }
            .topbar-actions { gap: 6px !important; }
            .topbar-theme { display: none !important; }
          }
        `}</style>

        <button
          type="button"
          className="btn-icon nav-search-btn"
          data-tour="search-button"
          onClick={() => setSearchOpen(true)}
          aria-label="Search or scan a barcode"
        >
          <Search size={22} />
        </button>

        <div className="mobile-hide nav-search-box" data-tour="search" style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          backgroundColor: 'var(--bg-input)',
          border: '1px solid var(--border-light)',
          borderRadius: '8px',
          padding: '10px 16px',
          flex: '1 1 180px',
          minWidth: 0,
          maxWidth: '400px'
        }}>
          {isSearching ? (
            <Loader2 size={18} className="animate-spin" color="var(--text-secondary)" style={{ marginRight: '12px', flexShrink: 0 }} />
          ) : (
            <Search size={18} color="var(--text-secondary)" style={{ marginRight: '12px', flexShrink: 0 }} />
          )}
        <input
          type="text"
          value={query}
          onChange={(e) => typed(e.target.value)}
          onKeyDown={handleSearch}
          {...comboProps('top-suggest')}
          placeholder="Search customers, bills, products..."
          aria-label="Search customers, bills, suppliers or products"
          style={{
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--text-primary)',
            width: '100%',
            fontSize: '14px',
            // The box looks about 38px tall, but the input itself is only as tall as one line of
            // text -- so on a tablet a tap near the top or bottom edge of the box landed on the
            // wrapper's padding and did nothing. Padding out and pulling the same amount back in
            // makes the input cover the whole box without moving anything.
            padding: '10px 0',
            margin: '-10px 0',
          }}
        />
        {/* A laptop with a webcam can scan too, so this is offered wherever the browser can read a
            barcode rather than on phones alone. */}
        {scanningSupported() && (
          <button type="button" className="btn-icon" onClick={() => setScanning(true)}
            aria-label="Scan a barcode with the camera" title="Scan a barcode"
            style={{ marginLeft: '8px', padding: '2px', flexShrink: 0, color: 'var(--text-secondary)' }}>
            <ScanLine size={18} />
          </button>
        )}
        {suggestOpen && <SuggestList id="top-suggest" className="ss-pop" query={query} s={sugg} active={active} onActive={setActive}
          onPick={(it) => pick(it.url)} onSeeAll={pick} />}
        </div>
        
        {locations.length > 0 && (
          <div data-tour="store-switcher" className="store-box" title={currentLocation ? `The store you are working in: ${currentLocation.name} (${currentLocation.code})` : 'The store you are working in'} style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-input)', border: '1px solid var(--border-light)', borderRadius: '8px', padding: '0 12px', height: '40px', minWidth: 0, flexShrink: 1, overflow: 'hidden' }}>
            <MapPin className="store-pin" size={16} color="var(--text-secondary)" style={{ marginRight: '8px', flexShrink: 0 }} />
            <Select
              value={currentLocation?.id || ''}
              onChange={(e) => setCurrentLocationId(e.target.value)}
              aria-label="The store you are working in"
              variant="ghost"
              style={{ width: '100%', minWidth: 0, maxWidth: '240px' }}
            >
              {/* The name, as people call the store. "Main Store (MAIN-STORE)" was cut to "Main Store (MAIN-ST…";
                  the code is added only when two stores share a name, so they can still be told apart. */}
              {locations.map(loc => (
                <option key={loc.id} value={loc.id}>
                  {locations.filter(l => l.name.trim().toLowerCase() === loc.name.trim().toLowerCase()).length > 1 ? `${loc.name} (${loc.code})` : loc.name}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>
      
      <div className="topbar-actions" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        {showSetupWarning && (
          <button type="button" className="setup-chip" onClick={() => window.dispatchEvent(new Event(OPEN_SETUP_EVENT))}
            aria-label={setupLeft ? `Complete your store setup: ${setupLeft} pending (${shopSetup.missing.join(', ')})` : 'Complete your store setup'}
            title={setupLeft ? `Pending: ${shopSetup.missing.join(', ')}` : 'Complete your store setup'}>
            <AlertTriangle size={15} />
            <span className="setup-chip-text">Complete setup</span>
            {setupLeft > 0 && <span className="setup-chip-count">{setupLeft}</span>}
          </button>
        )}
        <style>{`
          .setup-chip { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border-radius: 17px; cursor: pointer; white-space: nowrap;
            border: 1px solid #e7b416; background: rgba(231, 180, 22, .12); color: var(--text-primary); font-size: 12.5px; font-weight: 600; }
          .setup-chip svg { color: #b7860b; }
          .setup-chip:hover { background: rgba(231, 180, 22, .2); }
          .setup-chip:focus-visible { outline: 2px solid #e7b416; outline-offset: 2px; }
          .setup-chip-count { min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: #b7860b; color: #fff; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; }
          /* On a phone the bar has no room: the reminder is a strip under it (ShopSetup.jsx, SetupReminderStrip). */
          @media (max-width: 720px) { .setup-chip { display: none; } }
        `}</style>
        {/* Tablets: the menu with "Switch app" in it is closed there. A phone has it in that menu only. */}
        <AppSwitcher where="bar" />
        <div className="alert-dropdown-container" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/*
            The "new alert" notice, INSIDE the bar rather than hanging below it.

            It used to drop 40px under the bell as a 250px card, which on every screen is exactly
            where the page keeps its main buttons: it sat over Import Updates on Products, and on a
            phone over the page heading and the Active & Drafts filter. Closing on a click or after
            a few seconds only shortened how long it was in the way. In the bar it covers nothing.
            On a phone there is no room in the bar for words, so the bell's badge pulses instead.
          */}
          {showNotification && !isAlertMenuOpen && (
            <div className="new-alert-chip" role="status" style={{
              display: 'flex', alignItems: 'center', gap: '6px', height: '32px', padding: '0 4px 0 10px',
              borderRadius: '16px', border: '1px solid var(--accent-danger)', background: 'var(--bg-card)',
              fontSize: '12px', whiteSpace: 'nowrap', animation: 'newAlertIn 0.3s ease-out'
            }}>
              <button
                onClick={() => { setShowNotification(false); setIsAlertMenuOpen(true); }}
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600 }}
                title="Open the stock alerts"
              >
                {alertData?.unreadCount === 1 ? '1 new stock alert' : `${alertData?.unreadCount} new stock alerts`} · View
              </button>
              <button
                onClick={() => setShowNotification(false)}
                aria-label="Close this notice"
                title="Close"
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0 6px', fontSize: '16px', lineHeight: 1 }}
              >&times;</button>
            </div>
          )}
          <style>{`
            @keyframes newAlertIn { from { opacity: 0; transform: translateX(8px); } to { opacity: 1; transform: none; } }
            @keyframes newAlertPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.35); } }
            @media (max-width: 900px) { .new-alert-chip { display: none !important; } }
            .alert-badge.fresh { animation: newAlertPulse 0.9s ease-in-out 4; }
          `}</style>
          <button className="btn-icon" onClick={() => setIsAlertMenuOpen(!isAlertMenuOpen)} aria-label="Stock alerts" title="Stock alerts" data-tour="alerts" style={{ position: 'relative' }}>
            <Bell size={20} />
            {alertData?.unreadCount > 0 && (
              <span className={showNotification ? 'alert-badge fresh' : 'alert-badge'} style={{
                position: 'absolute', top: '-4px', right: '-4px',
                background: 'var(--accent-danger)', color: 'white',
                fontSize: '10px', fontWeight: 'bold', padding: '2px 6px',
                borderRadius: '10px'
              }}>
                {alertData.unreadCount}
              </span>
            )}
          </button>
          
          {/* Alert Dropdown Menu */}
          {isAlertMenuOpen && (
            <div className="alert-pop" style={{
              position: 'absolute', top: '48px', right: 0, width: '320px',
              background: 'var(--bg-card)', border: '1px solid var(--border-light)',
              borderRadius: '8px', boxShadow: 'var(--shadow-panel)',
              zIndex: 100, overflow: 'hidden', display: 'flex', flexDirection: 'column'
            }}>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>Recent Alerts</span>
                {alertData?.unreadCount > 0 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (markAllAlertsRead.isPending) return;
                      markAllAlertsRead.mutate();
                    }}
                    style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 500 }}
                  >
                    <CheckCheck size={14} /> Mark all read
                  </button>
                )}
              </div>
              <div className="alert-pop-list" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                {alertData?.alerts?.length > 0 ? (
                  alertData.alerts.slice(0, 5).map(alert => (
                    <div
                      key={alert.id}
                      onClick={() => {
                        if (!alert.isRead) markAlertRead.mutate(alert.id);
                        setIsAlertMenuOpen(false);
                        navigate('/inventory/alerts');
                      }}
                      style={{
                        padding: '12px 16px', borderBottom: '1px solid var(--border-light)',
                        cursor: 'pointer', background: alert.isPinned ? 'rgba(212, 175, 55, 0.08)' : (!alert.isRead ? 'rgba(239, 68, 68, 0.05)' : 'transparent'),
                        transition: 'background 0.2s'
                      }}
                      onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-hover)'}
                      onMouseOut={(e) => e.currentTarget.style.backgroundColor = alert.isPinned ? 'rgba(212, 175, 55, 0.08)' : (!alert.isRead ? 'rgba(239, 68, 68, 0.05)' : 'transparent')}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px', gap: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {alert.isPinned && <Pin size={11} style={{ color: 'var(--accent-gold)', flexShrink: 0 }} fill="var(--accent-gold)" />}
                          {/* An alert is not always about a product. An online order has no
                              variant, so productTitle is null and this row had no heading at
                              all -- the words "New online order SO-000005" were written, sent,
                              and shown nowhere. Fall back to the alert's own title. */}
                          {alert.productTitle || alert.title}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          {/* Anything that was not OUT_OF_STOCK was called LOW STOCK, so a new
                              online order -- money waiting to be packed -- was labelled as a
                              stock warning. Named from the type, with an unknown one falling
                              back to its own words rather than to somebody else's. */}
                          <span style={{ fontSize: '11px', color: ALERT_TONE[alert.type] ?? 'var(--accent-gold)' }}>
                            {alertLabel(alert)}
                          </span>
                          <button
                            title={alert.isPinned ? 'Unpin' : 'Pin'}
                            onClick={(e) => { e.stopPropagation(); togglePinAlert.mutate(alert.id); }}
                            style={{ background: 'none', border: 'none', padding: '2px', cursor: 'pointer', color: alert.isPinned ? 'var(--accent-gold)' : 'var(--text-muted)', display: 'flex' }}
                          >
                            <Pin size={13} fill={alert.isPinned ? 'var(--accent-gold)' : 'none'} />
                          </button>
                          {/* Scoped to this alert -- see AlertCenter for why the shared
                              isPending alone is the wrong test. */}
                          <button
                            title="Dismiss"
                            onClick={(e) => { e.stopPropagation(); deleteAlert.mutate(alert.id); }}
                            disabled={deleteAlert.isPending && deleteAlert.variables === alert.id}
                            style={{
                              background: 'none', border: 'none', padding: '2px', display: 'flex',
                              color: 'var(--text-muted)',
                              opacity: deleteAlert.isPending && deleteAlert.variables === alert.id ? 0.4 : 1,
                              cursor: deleteAlert.isPending && deleteAlert.variables === alert.id ? 'wait' : 'pointer'
                            }}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </div>
                      <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>{alert.message}</p>
                    </div>
                  ))
                ) : (
                  <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                    No recent alerts.
                  </div>
                )}
              </div>
              {can('inventory:view') && <div 
                onClick={() => { setIsAlertMenuOpen(false); navigate('/inventory/alerts'); }}
                style={{ padding: '12px', textAlign: 'center', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '13px', fontWeight: 500, cursor: 'pointer', borderTop: '1px solid var(--border-light)' }}
              >
                View All Alerts
              </div>}
            </div>
          )}
        </div>
        {/* The guide for the screen you are on, in a new tab so a half-finished sale or order is not lost.
            Only the path is passed; the Help Center (loaded separately) picks the page. */}
        <a
          className="btn-icon"
          href={`/help?from=${encodeURIComponent(route.pathname)}`}
          target="_blank"
          rel="noopener"
          aria-label="Help for this screen"
          title="Help for this screen"
          data-tour="help"
          style={{ display: 'grid', placeItems: 'center' }}
        >
          <HelpCircle size={20} />
        </a>
        <button className="btn-icon topbar-theme" onClick={toggleTheme} aria-label="Light or dark theme" title="Light or dark theme" data-tour="theme">
          {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
        </button>
      </div>

      {/* The phone's search: over the page, because the bar has no room for a box. */}
      {searchOpen && (
        <div role="dialog" aria-label="Search" onClick={() => setSearchOpen(false)} style={{
          position: 'fixed', inset: 0, zIndex: 9000, background: 'rgba(0,0,0,.45)',
          display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '16px'
        }}>
          <div onClick={(e) => e.stopPropagation()} style={{
            background: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)',
            width: '100%', maxWidth: '520px', padding: '14px', display: 'grid', gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {isSearching
                ? <Loader2 size={18} className="animate-spin" color="var(--text-secondary)" />
                : <Search size={18} color="var(--text-secondary)" />}
              <input
                autoFocus
                className="input-field"
                value={query}
                onChange={(e) => typed(e.target.value)}
                onKeyDown={handleSearch}
                {...comboProps('phone-suggest')}
                placeholder="Name, phone, bill or SKU"
                aria-label="Search customers, bills, suppliers or products"
                style={{ flex: 1, minWidth: 0 }}
              />
              <button type="button" className="btn-icon" onClick={() => setSearchOpen(false)} aria-label="Close search">
                <X size={20} />
              </button>
            </div>

            {suggestOpen && <SuggestList id="phone-suggest" query={query} s={sugg} active={active} onActive={setActive}
              onPick={(it) => pick(it.url)} onSeeAll={pick} />}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="btn-primary" onClick={() => runSearch(query)}
                disabled={!query.trim() || isSearching} style={{ flex: 1 }}>
                {isSearching ? 'Looking…' : 'Search'}
              </button>
              {scanningSupported() && (
                <button type="button" className="btn-secondary" onClick={() => setScanning(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <ScanLine size={16} /> Scan
                </button>
              )}
            </div>

            {!scanningSupported() && (
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>
                This browser cannot open the camera, so scanning is off here. Type the code instead.
              </p>
            )}
          </div>
        </div>
      )}

      {scanning && (
        <BarcodeScanner
          onFound={onScanned}
          onClose={() => setScanning(false)}
          title="Point at the barcode"
        />
      )}
    </nav>
  );
}
