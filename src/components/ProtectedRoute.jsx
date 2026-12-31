import React from 'react';
import { Navigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { holdsEverything } from '../lib/authority';
import { LocationProvider } from '../contexts/LocationContext';
import { UnsavedWorkProvider } from '../contexts/UnsavedWorkContext';

import PageLoader from '../components/PageLoader';
import NoAccess from './NoAccess';
import ChooseApp from '../pages/ChooseApp';
import Arrived from './apps/Arrived';

export default function ProtectedRoute({ requiredRole, requiredPermission }) {
  const { isAuthenticated, user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <PageLoader fullScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  // A client without the Inventory module (26 Nov 2026): its apps instead of Inventory's screens; Team members stays.
  if (user && Array.isArray(user.modules) && !user.modules.includes('inventory')) {
    const params = new URLSearchParams(location.search);
    const team = location.pathname === '/settings' && ['USERS', 'ROLES'].includes(params.get('section') ?? '');
    if (!team) return <ChooseApp />;
  }
  // The shop has Inventory, but nothing in it is this person's (only CRM's): their apps. Settings stays, for their own profile.
  if (user?.apps?.length && !user.apps.includes('inventory') && location.pathname !== '/settings') return <ChooseApp />;

  if (user) {
    if (holdsEverything(user)) {
      // The owner's '*' grant passes every route.
    } else {
      // Refused in place, keeping the URL, rather than redirected to /unauthorized.
      //
      // A redirect throws away what they were trying to reach, so the back button returns them
      // to the same refusal and the address bar no longer says where they were going. Staying
      // put means a role that gains the permission later can simply reload.
      if (requiredRole && !user.roles?.includes(requiredRole)) {
        return <><Arrived /><NoAccess variant="page" message="This part of the app isn't part of your role." /></>;
      }
      if (requiredPermission && !user.permissions?.includes(requiredPermission)) {
        return <><Arrived /><NoAccess variant="page" message="This part of the app isn't part of your role. Ask whoever manages your team if you need it." /></>;
      }
    }
  }

  return (
    // Outside the store picker, so a screen can say "I am holding work" before the picker asks.
    <UnsavedWorkProvider>
      <LocationProvider>
        <Arrived settle />
        <Outlet />
      </LocationProvider>
    </UnsavedWorkProvider>
  );
}
