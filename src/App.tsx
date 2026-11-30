import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { isConfigured } from './lib/supabase';
import { isManagerRole } from './lib/format';
import Layout from './components/Layout';
import { Button, Card, Loading } from './components/ui';
import SetupNeeded from './pages/SetupNeeded';
import Login from './pages/Login';
import Devices from './pages/Devices';
import Today from './pages/Today';
import Dashboard from './pages/Dashboard';
import CheckIn from './pages/CheckIn';
import Leads from './pages/Leads';
import LeadForm from './pages/LeadForm';
import LeadDetail from './pages/LeadDetail';
import Meetings from './pages/Meetings';
import MeetingForm from './pages/MeetingForm';
import MeetingDetail from './pages/MeetingDetail';
import Feed from './pages/Feed';
import Team from './pages/Team';
import Notifications from './pages/Notifications';
import Me from './pages/Me';
import Sites from './pages/Sites';
import SiteDetail from './pages/SiteDetail';
import SiteUpdateForm from './pages/SiteUpdateForm';
import LiveMap from './pages/LiveMap';
import SiteForm from './pages/SiteForm';
import NearbyMap from './pages/NearbyMap';

function Protected({ children }: { children: ReactNode }) {
  const { session, profile, loading, signOut } = useAuth();
  const location = useLocation();

  if (loading) return <Loading />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!profile || !profile.active) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <Card>
          <h1 className="text-lg font-bold">Your account is not active</h1>
          <p className="mt-2 text-sm text-slate-600">
            {session.user.email} is signed in, but has no active FieldTrack profile. Ask the CEO or an admin to add you
            on the Team page.
          </p>
          <Button variant="secondary" className="mt-4" onClick={() => void signOut()}>
            Sign out
          </Button>
        </Card>
      </div>
    );
  }
  return <>{children}</>;
}

function Home() {
  const { profile } = useAuth();
  if (profile?.role === 'ceo') return <Dashboard ceo />;
  return profile && isManagerRole(profile.role) ? <Dashboard /> : <Today />;
}

function NotFound() {
  return (
    <div className="py-16 text-center">
      <p className="font-medium">That page does not exist.</p>
    </div>
  );
}

export default function App() {
  if (!isConfigured) return <SetupNeeded />;

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/devices" element={<Devices />} />
          <Route
            element={
              <Protected>
                <Layout />
              </Protected>
            }
          >
            <Route index element={<Home />} />
            <Route path="check-in" element={<CheckIn />} />
            <Route path="leads" element={<Leads />} />
            <Route path="leads/new" element={<LeadForm />} />
            <Route path="leads/:id" element={<LeadDetail />} />
            <Route path="meetings" element={<Meetings />} />
            <Route path="meetings/new" element={<MeetingForm />} />
            <Route path="meetings/:id" element={<MeetingDetail />} />
            <Route path="feed" element={<Feed />} />
            <Route path="team" element={<Team />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="me" element={<Me />} />
            <Route path="sites" element={<Sites />} />
            <Route path="sites/new" element={<SiteForm />} />
            <Route path="sites/:id" element={<SiteDetail />} />
            <Route path="sites/:id/edit" element={<SiteForm />} />
            <Route path="updates/new" element={<SiteUpdateForm />} />
            <Route path="live" element={<LiveMap />} />
            <Route path="nearby" element={<NearbyMap />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
