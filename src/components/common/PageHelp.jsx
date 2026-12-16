import React from 'react';
import {
  LayoutDashboard, Package, PackagePlus, ShoppingBag, RotateCcw, Percent, Users, Gift, BookOpen, BarChart3, Boxes, Bell,
  ClipboardCheck, History, Truck, FileText, MapPin, Layers, Settings, Film, Store, KeyRound, MessageCircle, Shield, Lock,
  ScanLine, ArrowRightLeft, PackageSearch, AlertTriangle, Grid3x3, Wallet, Receipt, UserCog, Plug, Printer, ListChecks, Search
} from 'lucide-react';
import HowItWorks from './HowItWorks';
import { PAGE_HELP } from '../../help/pageHelp';
import { pageHelpIn } from '../../help/popupLang';

/** The icons a page's help may name (pageHelp entries say `icon: 'Percent'`). Listed, not `import *`, to keep the bundle small. */
const ICONS = {
  LayoutDashboard, Package, PackagePlus, ShoppingBag, RotateCcw, Percent, Users, Gift, BookOpen, BarChart3, Boxes, Bell,
  ClipboardCheck, History, Truck, FileText, MapPin, Layers, Settings, Film, Store, KeyRound, MessageCircle, Shield, Lock,
  ScanLine, ArrowRightLeft, PackageSearch, AlertTriangle, Grid3x3, Wallet, Receipt, UserCog, Plug, Printer, ListChecks, Search
};

/**
 * The "How it works" button for a whole page (30 Nov 2026, owner: "add how it works pop-ups for every page"). Sits
 * beside the page's title. The words live in help/pageHelp/*.js, one entry per page, written from that page's Help
 * Center guide so the two never disagree; "Read the full guide" opens that guide.
 */
export default function PageHelp({ id }) {
  const h = PAGE_HELP[id];
  if (!h) return null;
  // In the language chosen in Help (16 Dec 2026): help/pageHelp/i18n/<lang>.txt, English where a part is missing.
  return <HowItWorks id={`page-${id}`} title={h.title} summary={h.summary} icon={ICONS[h.icon]} steps={h.steps} good={h.good} guide={h.guide} localize={localizeFor(id)} />;
}

export const PAGE_HELP_ICONS = Object.keys(ICONS);

// One function per page id, made once, so the pop-up does not reload its words on every render.
const made = new Map();
const localizeFor = (id) => { if (!made.has(id)) made.set(id, async (lang) => (await pageHelpIn(lang))?.[id] ?? null); return made.get(id); };
