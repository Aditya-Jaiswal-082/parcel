// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { SiteProvider } from './lib/site';
import { AuthProvider, homeFor, Only, useAuth } from './lib/auth';
import { FeedbackProvider } from './ui/feedback';
import { Empty, Loading, Page } from './ui/bits';
import Footer from './ui/Footer';
import Nav from './ui/Nav';
import { Outdated, Safety } from './ui/Safety';
import Home from './pages/Home';
import { ForgotPassword, Login, ResetPassword, Signup, TwoStep, VerifyEmail } from './pages/Account';

const Track = lazy(() => import('./pages/Track'));
const Book = lazy(() => import('./pages/Book'));
const MyDeliveries = lazy(() => import('./pages/MyDeliveries'));
const UserDashboard = lazy(() => import('./pages/UserDashboard'));
const Receipt = lazy(() => import('./pages/Receipt'));
const AgentDashboard = lazy(() => import('./pages/AgentDashboard'));
const AgentDeliveries = lazy(() => import('./pages/AgentDeliveries'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Help = lazy(() => import('./pages/Help'));
const About = lazy(() => import('./pages/About'));
const HowItWorks = lazy(() => import('./pages/HowItWorks'));
const PriceList = lazy(() => import('./pages/PriceList'));
const AreaList = lazy(() => import('./pages/AreaList'));
const ForSellers = lazy(() => import('./pages/ForSellers'));
const Items = lazy(() => import('./pages/Items'));
const Prepaid = lazy(() => import('./pages/Prepaid'));
const Claims = lazy(() => import('./pages/Claims'));
const AgentRoute = lazy(() => import('./pages/AgentRoute'));
const AgentEarnings = lazy(() => import('./pages/AgentEarnings'));
const RoutesPage = lazy(() => import('./pages/admin/Routes'));
const Payments = lazy(() => import('./pages/admin/Payments'));
const AdminClaims = lazy(() => import('./pages/admin/Claims'));
const Reviews = lazy(() => import('./pages/admin/Reviews'));
const Terms = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Terms })));
const Privacy = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })));
const Admin = lazy(() => import('./pages/admin/Layout'));
const Overview = lazy(() => import('./pages/admin/Overview'));
const Deliveries = lazy(() => import('./pages/admin/Deliveries'));
const Areas = lazy(() => import('./pages/admin/Areas'));
const SettingsPage = lazy(() => import('./pages/admin/Settings'));
const Agents = lazy(() => import('./pages/admin/Agents'));
const People = lazy(() => import('./pages/admin/People'));
const Support = lazy(() => import('./pages/admin/Support'));
const Activity = lazy(() => import('./pages/admin/Activity'));
const System = lazy(() => import('./pages/admin/System'));
const Profile = lazy(() => import('./pages/Profile'));

function Dashboard() {
  const { user } = useAuth();
  return <Navigate to={homeFor(user.role)} replace />;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { if (!window.location.hash) window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function Guarded({ children }) {
  return <Safety at={useLocation().pathname}>{children}</Safety>;
}

const NotFound = () => (
  <Page title="Page not found">
    <Empty title="Nothing lives at this address" action={<Link className="btn btn-primary" to="/">Go to the home page</Link>}>
      The link may be old or mistyped.
    </Empty>
  </Page>
);

const booking = ['user', 'admin'];

// The build passes a router and starting data to write the public pages out as HTML
export default function App({ Router = BrowserRouter, site, ...router }) {
  return (
    <Router {...router}>
      <SiteProvider initial={site}>
      <AuthProvider>
        <FeedbackProvider>
          <ScrollToTop />
          <Nav />
          <Outdated />
          <Guarded>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password/:token" element={<ResetPassword />} />
              <Route path="/two-step" element={<TwoStep />} />
              <Route path="/verify-email/:token" element={<VerifyEmail />} />
              <Route path="/track/:id?" element={<Track />} />
              <Route path="/help" element={<Help />} />
              <Route path="/about" element={<About />} />
              <Route path="/how-it-works" element={<HowItWorks />} />
              <Route path="/prices" element={<PriceList />} />
              <Route path="/areas" element={<AreaList />} />
              <Route path="/for-sellers" element={<ForSellers />} />
              <Route path="/items" element={<Items />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/dashboard" element={<Only><Dashboard /></Only>} />
              <Route path="/profile" element={<Only><Profile /></Only>} />
              <Route path="/notifications" element={<Only><Notifications /></Only>} />

              <Route path="/UserDashboard" element={<Only roles={booking}><UserDashboard /></Only>} />
              <Route path="/addtocart" element={<Only roles={booking}><Book /></Only>} />
              <Route path="/payment" element={<Navigate to="/addtocart" replace />} />
              <Route path="/cart" element={<Only roles={booking}><MyDeliveries /></Only>} />
              <Route path="/prepaid" element={<Only roles={booking}><Prepaid /></Only>} />
              <Route path="/claims" element={<Only roles={booking}><Claims /></Only>} />
              <Route path="/receipt/:id" element={<Only roles={booking}><Receipt /></Only>} />

              <Route path="/AgentDashboard" element={<Only roles={['agent']}><AgentDashboard /></Only>} />
              <Route path="/agent-route" element={<Only roles={['agent']}><AgentRoute /></Only>} />
              <Route path="/agent-earnings" element={<Only roles={['agent']}><AgentEarnings /></Only>} />
              <Route path="/agent-deliveries" element={<Only roles={['agent']}><AgentDeliveries /></Only>} />

              <Route element={<Only roles={['admin']}><Admin /></Only>}>
                <Route path="/AdminDashboard" element={<Overview />} />
                <Route path="/admin/deliveries" element={<Deliveries />} />
                <Route path="/admin/routes" element={<RoutesPage />} />
                <Route path="/admin/payments" element={<Payments />} />
                <Route path="/admin/claims" element={<AdminClaims />} />
                <Route path="/admin/reviews" element={<Reviews />} />
                <Route path="/admin/areas" element={<Areas />} />
                <Route path="/admin/settings" element={<SettingsPage />} />
                <Route path="/admin/agents" element={<Agents />} />
                <Route path="/admin/users" element={<People />} />
                <Route path="/admin/support" element={<Support />} />
                <Route path="/admin/activity" element={<Activity />} />
                <Route path="/admin/system" element={<System />} />
              </Route>
              <Route path="/adminassigndelivery" element={<Navigate to="/admin/deliveries?show=waiting" replace />} />
              <Route path="/agentmonitor" element={<Navigate to="/admin/agents" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            <Footer />
          </Suspense>
          </Guarded>
        </FeedbackProvider>
      </AuthProvider>
      </SiteProvider>
    </Router>
  );
}
