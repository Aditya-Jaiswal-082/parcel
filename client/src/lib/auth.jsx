import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api } from './api';
import { Loading } from '../ui/bits';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export const homeFor = (role) =>
  ({ admin: '/AdminDashboard', agent: '/AgentDashboard', user: '/UserDashboard' })[role] || '/login';

export const savedKey = (userId) => `savedAddresses:${userId}`;

export function AuthProvider({ children }) {
  // undefined: still checking, null: signed out
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    api.get('/auth/me').then((r) => setUser(r.user), () => setUser(null));
    const ended = () => setUser(null);
    window.addEventListener('session-ended', ended);
    return () => window.removeEventListener('session-ended', ended);
  }, []);

  const logout = useCallback(
    async (everywhere = false) => {
      await api.post(everywhere ? '/auth/logout-all' : '/auth/logout');
      if (user) localStorage.removeItem(savedKey(user.id));
      setUser(null);
    },
    [user]
  );

  const value = useMemo(() => ({ user, setUser, logout }), [user, logout]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

// Convenience only: it keeps people on pages meant for them. The server enforces access.
export function Only({ roles, children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (user === undefined) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.step) return <Navigate to="/two-step" replace state={location.state} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}
