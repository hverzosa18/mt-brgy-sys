import { createBrowserRouter } from 'react-router';
import { useAuth } from '@/context/AuthContext';
import { AppShell } from '@/layouts/AppShell';
import { adminNav, brgyNav } from '@/layouts/navigation';
import AdminAuditTrail from '@/pages/admin/AuditTrail';
import AdminBarangayDetail from '@/pages/admin/BarangayDetail';
import AdminBarangays from '@/pages/admin/Barangays';
import AdminDashboard from '@/pages/admin/Dashboard';
import AdminEligibilityTypes from '@/pages/admin/EligibilityTypes';
import AdminLocations from '@/pages/admin/Locations';
import AdminUsers from '@/pages/admin/Users';
import Login from '@/pages/auth/Login';
import BrgyActivity from '@/pages/brgy/Activity';
import BrgyDashboard from '@/pages/brgy/Dashboard';
import BrgyEligibility from '@/pages/brgy/Eligibility';
import BrgyReports from '@/pages/brgy/Reports';
import HouseholdDetail from '@/pages/brgy/HouseholdDetail';
import BrgyHouseholds from '@/pages/brgy/Households';
import ResidentFormPage from '@/pages/brgy/ResidentForm';
import BrgyResidents from '@/pages/brgy/Residents';
import BrgyUsers from '@/pages/brgy/Users';
import NotFound from '@/pages/NotFound';
import { GuestOnly, HomeRedirect, RequireAuth } from './guards';

function BrgyShell() {
  const { user } = useAuth();
  return <AppShell nav={brgyNav(user?.role)} />;
}

export const router = createBrowserRouter([
  { path: '/', element: <HomeRedirect /> },
  {
    element: <GuestOnly />,
    children: [{ path: '/login', element: <Login /> }],
  },
  {
    path: '/admin',
    element: <RequireAuth roles={['super_admin']} />,
    children: [
      {
        element: <AppShell nav={adminNav} />,
        children: [
          { index: true, element: <HomeRedirect /> },
          { path: 'dashboard', element: <AdminDashboard /> },
          { path: 'barangays', element: <AdminBarangays /> },
          { path: 'barangays/:id', element: <AdminBarangayDetail /> },
          { path: 'locations', element: <AdminLocations /> },
          { path: 'users', element: <AdminUsers /> },
          { path: 'audit-trail', element: <AdminAuditTrail /> },
          { path: 'sectors', element: <AdminEligibilityTypes /> },
        ],
      },
    ],
  },
  {
    path: '/brgy',
    element: <RequireAuth roles={['brgy_admin', 'brgy_staff', 'viewer']} />,
    children: [
      {
        element: <BrgyShell />,
        children: [
          { index: true, element: <HomeRedirect /> },
          { path: 'dashboard', element: <BrgyDashboard /> },
          { path: 'residents', element: <BrgyResidents /> },
          { path: 'residents/:id', element: <ResidentFormPage /> },
          { path: 'households', element: <BrgyHouseholds /> },
          { path: 'households/:id', element: <HouseholdDetail /> },
          { path: 'eligibility', element: <BrgyEligibility /> },
          { path: 'reports', element: <BrgyReports /> },
          {
            element: <RequireAuth roles={['brgy_admin', 'brgy_staff']} />,
            children: [{ path: 'residents/new', element: <ResidentFormPage key="new" /> }],
          },
          {
            element: <RequireAuth roles={['brgy_admin']} />,
            children: [
              { path: 'users', element: <BrgyUsers /> },
              { path: 'activity', element: <BrgyActivity /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFound /> },
]);
