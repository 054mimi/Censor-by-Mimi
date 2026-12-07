/* Censor by Mimi source guide: React administrator dashboard source */
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { createBrowserRouter, Navigate, Outlet, type RouteObject } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { AuthGate } from '../components/layout/AuthGate';
import { RouteSkeleton } from '../components/ui/RouteSkeleton';
import { RouteError } from '../components/ui/RouteError';

/** Page-level route registry: lazy-loads feature pages and mounts them beneath the authenticated application shell. */
const DashboardPage = lazy(() => import('../pages/Dashboard/DashboardPage'));
const ProtectionPage = lazy(() => import('../pages/Protection/ProtectionPage'));
const CategoriesPage = lazy(() => import('../pages/Categories/CategoriesPage'));
const WebsitesPage = lazy(() => import('../pages/Websites/WebsitesPage'));
const DevicesPage = lazy(() => import('../pages/Devices/DevicesPage'));
const DNSManagementPage = lazy(() => import('../pages/DNSManagement/DNSManagementPage'));
const PoliciesPage = lazy(() => import('../pages/Policies/PoliciesPage'));
const IntelligencePage = lazy(() => import('../pages/Intelligence/IntelligencePage'));
const SettingsPage = lazy(() => import('../pages/Settings/SettingsPage'));
const DiagnosticsPage = lazy(() => import('../pages/Diagnostics/DiagnosticsPage'));

function lazyPage(Component: LazyExoticComponent<ComponentType>, page:string) {
  return <Suspense fallback={<RouteSkeleton page={page} />}><Component /></Suspense>;
}

/** Composes the authentication gate with the shared shell so nested dashboard routes render only for an authorized administrator. */
function ProtectedLayout() {
  return <AuthGate><AppShell><Outlet /></AppShell></AuthGate>;
}

/** Canonical route table consumed by the browser router and navigation tests. */
export const appRoutes:RouteObject[] = [
  { path: '/', element: <Navigate to="/dashboard" replace /> },
  {
    element: <ProtectedLayout />,
    errorElement: <RouteError />,
    children: [
      { path: '/dashboard', element: lazyPage(DashboardPage,'dashboard') },
      { path: '/protection', element: lazyPage(ProtectionPage,'protection') },
      { path: '/categories', element: lazyPage(CategoriesPage,'categories') },
      { path: '/websites', element: lazyPage(WebsitesPage,'websites') },
      { path: '/devices', element: lazyPage(DevicesPage,'devices') },
      { path: '/dns-management', element: lazyPage(DNSManagementPage,'dns') },
      { path: '/policies', element: lazyPage(PoliciesPage,'policies') },
      { path: '/intelligence', element: lazyPage(IntelligencePage,'intelligence') },
      { path: '/settings', element: lazyPage(SettingsPage,'settings') },
      { path: '/diagnostics', element: lazyPage(DiagnosticsPage,'diagnostics') },
      { path: '*', element: <RouteError notFound /> },
    ],
  },
];
export const router = createBrowserRouter(appRoutes);
