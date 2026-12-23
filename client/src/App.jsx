import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, homeFor, Only, useAuth } from './lib/auth';
import { FeedbackProvider } from './ui/feedback';
import { Empty, Loading, Page } from './ui/bits';
import Nav from './ui/Nav';
import Home from './pages/Home';
import { ForgotPassword, Login, ResetPassword, Signup, TwoStep, VerifyEmail } from './pages/Account';

const Track = lazy(() => import('./pages/Track'));
const Book = lazy(() => import('./pages/Book'));
const MyDeliveries = lazy(() => import('./pages/MyDeliveries'));
const UserDashboard = lazy(() => import('./pages/UserDashboard'));
const Receipt = lazy(() => import('./pages/Receipt'));
const AgentDashboard = lazy(() => import('./pages/AgentDashboard'));
const AgentDeliveries = lazy(() => import('./pages/AgentDeliveries'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const AdminAssign = lazy(() => import('./pages/AdminAssign'));
const AdminUsers = lazy(() => import('./pages/AdminUsers'));
const AgentMonitor = lazy(() => import('./pages/AgentMonitor'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Profile = lazy(() => import('./pages/Profile'));

function Dashboard() {
  const { user } = useAuth();
  return <Navigate to={homeFor(user.role)} replace />;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

const NotFound = () => (
  <Page title="Page not found">
    <Empty title="Nothing lives at this address" action={<Link className="btn btn-primary" to="/">Go to the home page</Link>}>
      The link may be old or mistyped.
    </Empty>
  </Page>
);

const booking = ['user', 'admin'];

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <FeedbackProvider>
          <ScrollToTop />
          <Nav />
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
              <Route path="/dashboard" element={<Only><Dashboard /></Only>} />
              <Route path="/profile" element={<Only><Profile /></Only>} />
              <Route path="/notifications" element={<Only><Notifications /></Only>} />

              <Route path="/UserDashboard" element={<Only roles={booking}><UserDashboard /></Only>} />
              <Route path="/addtocart" element={<Only roles={booking}><Book /></Only>} />
              <Route path="/payment" element={<Navigate to="/addtocart" replace />} />
              <Route path="/cart" element={<Only roles={booking}><MyDeliveries /></Only>} />
              <Route path="/receipt/:id" element={<Only roles={booking}><Receipt /></Only>} />

              <Route path="/AgentDashboard" element={<Only roles={['agent']}><AgentDashboard /></Only>} />
              <Route path="/agent-deliveries" element={<Only roles={['agent']}><AgentDeliveries /></Only>} />

              <Route path="/AdminDashboard" element={<Only roles={['admin']}><AdminDashboard /></Only>} />
              <Route path="/adminassigndelivery" element={<Only roles={['admin']}><AdminAssign /></Only>} />
              <Route path="/admin/users" element={<Only roles={['admin']}><AdminUsers /></Only>} />
              <Route path="/agentmonitor" element={<Only roles={['admin']}><AgentMonitor /></Only>} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </FeedbackProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
