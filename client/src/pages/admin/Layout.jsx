// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ADMIN_LINKS } from '../../lib/admin';
import { Safety } from '../../ui/Safety';
import { useData } from '../../lib/useData';

export default function AdminLayout() {
  const overview = useData('/admin/overview', { poll: 30000 });
  const { pathname } = useLocation();
  useEffect(() => { document.querySelector('.admin-nav .active')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [pathname]);
  const o = overview.data;
  const badge = { '/admin/claims': o?.claims?.length, '/admin/payments': o?.payments, '/admin/support': o?.tickets, '/admin/deliveries': o && (o.statuses.pending || 0) + (o.statuses.created || 0) };
  return (
    <div className="admin wrap">
      <nav className="admin-nav" aria-label="Control centre">
        {ADMIN_LINKS.map(([to, label]) => (
          <NavLink key={to} to={to}>{label}{badge[to] > 0 && <span className="nav-badge">{badge[to]}</span>}</NavLink>
        ))}
      </nav>
      <Safety at={pathname}><Outlet context={overview} /></Safety>
    </div>
  );
}
