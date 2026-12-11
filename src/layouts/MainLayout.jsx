import React, { useState, useEffect, Suspense } from 'react';
import PageLoading from '../components/common/PageLoading';
import { Outlet, useLocation } from 'react-router-dom';
import TopNav from '../components/TopNav';
import Sidebar from '../components/Sidebar';
import ImpersonationBanner from '../components/ImpersonationBanner';
import WelcomeTour from '../components/onboarding/WelcomeTour';
import ShopSetup, { SetupReminderStrip } from '../components/onboarding/ShopSetup';
import PhotoJobsBadge from '../components/PhotoJobsBadge';
import LowWalletPopup from '../components/logistics/LowWalletPopup';
import { useLiveUpdates } from '../hooks/useLiveUpdates';

export default function MainLayout() {
  // Open screens update by themselves when anything changes in the shop (PLAN-live.md).
  useLiveUpdates();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Close mobile menu on route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  return (
    <>
      <ImpersonationBanner />
      {/* Inside the shell, so the menu and top bar it points at are already on screen. */}
      {/* "Set up your shop" first, for the owner; the tour waits for it (PLAN-onboarding-setup.md). */}
      <ShopSetup />
      <WelcomeTour />
      {/*
        Here rather than on the product screen, because that is the whole point: the photographs
        finish while the shop is somewhere else entirely, and the notice has to reach them there.
        It portals to the body, so where it sits in this tree decides only WHEN it is mounted --
        every signed-in page -- and not where it appears.
      */}
      <PhotoJobsBadge />
      <LowWalletPopup />
      <div className="app-container">
        {/* Mobile Overlay */}
        {isMobileMenuOpen && (
          <div
            className="sidebar-overlay"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}

        <Sidebar isOpen={isMobileMenuOpen} />
        <div className="content-wrapper">
          <TopNav onMenuClick={() => setIsMobileMenuOpen(true)} />
          <SetupReminderStrip />
          <main className="main-content" id="main-scroll-container">
            {/*
              No AnimatePresence, and no exit animation, on purpose.

              This was <AnimatePresence mode="wait"> around a motion.div keyed on the path.
              `mode="wait"` means exactly this: do not mount the incoming page until the
              outgoing one has FINISHED animating out. That is a promise the layout cannot
              keep. If the exit never completes -- a second navigation inside the 200ms, a
              re-render interrupting the sequence, a background tab whose frames the browser
              has throttled -- the old page is already gone and the new one is never mounted.

              What that looks like is the content area going blank while the sidebar and the
              header, which live outside it, carry on as normal. Nothing throws, so nothing
              is logged and no error boundary fires; the app is simply waiting. Every later
              navigation is blank too, because it is still waiting, and only a full reload
              clears it by remounting the whole thing. Reported from production on a product
              page, then on every page after it.

              Nothing here withholds a page any more: the new one mounts immediately and
              fades in on its own. That also takes 200ms off every navigation in the app,
              which was the price being paid for the fade that is now gone.

              1 Dec: the fade is plain CSS now (index.css, "Changing pages"), opacity only. Every page used
              to slide up 10px, flash "LOADING...", then drop its rows in one by one; owner: "animation is
              not good" when changing pages. Now whatever lands here fades in once -- the page, and again
              the real page when it replaces its loader -- and the loader itself waits before showing.
            */}
            <div key={location.pathname} className="content-container">
              <Suspense fallback={<PageLoading />}><Outlet /></Suspense>
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
