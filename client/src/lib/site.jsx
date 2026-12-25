// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api';

// Where we deliver, whether bookings are open, and how to reach support. All set by the admin.
const NEEDS = 6; // the server version this website was built for
const SiteContext = createContext(null);
export const useSite = () => useContext(SiteContext);

export function SiteProvider({ children, initial = null }) {
  const [site, setSite] = useState(initial);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(
    () => api.get('/site').then((s) => { setSite(s); setFailed(false); }, () => setFailed(true)),
    []
  );
  useEffect(() => { reload(); }, [reload]);
  // A sleeping server can take a minute to wake, so keep trying quietly
  useEffect(() => {
    if (!failed || site) return undefined;
    const timer = setInterval(reload, 6000);
    return () => clearInterval(timer);
  }, [failed, site, reload]);
  const value = useMemo(
    () => ({ site, failed, reload, outdated: !!site && !(site.version >= NEEDS), areaOf: (code) => site?.areas.find((a) => a.pincode === code) }),
    [site, failed, reload]
  );
  return <SiteContext value={value}>{children}</SiteContext>;
}
