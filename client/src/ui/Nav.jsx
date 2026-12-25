// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, House, LayoutGrid, LogOut, Menu, Package, Plus, Route, Search, Ticket, User, Wallet, X } from 'lucide-react';
import { ADMIN_LINKS } from '../lib/admin';
import { useAuth } from '../lib/auth';
import { useFeedback } from './feedback';
import { titleFor } from '../lib/seo';
import { api } from '../lib/api';

const LINKS = {
  user: [['/UserDashboard', 'Overview'], ['/addtocart', 'Send a parcel'], ['/cart', 'My deliveries'], ['/prepaid', 'Prepaid']],
  agent: [['/agent-route', 'My route'], ['/AgentDashboard', 'Find jobs'], ['/agent-deliveries', 'My deliveries'], ['/agent-earnings', 'My pay']],
  admin: [['/AdminDashboard', 'Control centre'], ['/addtocart', 'Send a parcel']],
};

// The bar along the bottom on phones, within reach of a thumb
const TABS = {
  user: [['/UserDashboard', 'Home', House], ['/cart', 'Deliveries', Package], ['/addtocart', 'Send', Plus], ['/prepaid', 'Prepaid', Ticket]],
  agent: [['/agent-route', 'Route', Route], ['/agent-deliveries', 'Deliveries', Package], ['/AgentDashboard', 'Jobs', Search], ['/agent-earnings', 'Pay', Wallet]],
  admin: [['/AdminDashboard', 'Overview', LayoutGrid], ['/admin/deliveries', 'Deliveries', Package], ['/admin/routes', 'Routes', Route], ['/admin/payments', 'Payments', Wallet]],
};

export const Logo = () => (
  <span className="logo">
    <img src="/logo.png" alt="" width="42" height="50" />
    <span>Parcel Swift</span>
  </span>
);

export default function Nav() {
  const { user, logout } = useAuth();
  const { toast } = useFeedback();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [unread, setUnread] = useState(0);
  const menuRef = useRef(null);

  useEffect(() => { setOpen(false); setMenu(false); }, [pathname]);

  // Looks for news every 15 seconds and shows anything that arrived since the last look
  const seen = useRef(null);
  useEffect(() => {
    if (!user || user.step) { seen.current = null; return setUnread(0); }
    const load = async () => {
      if (document.hidden) return;
      try {
        const { unread, latest } = await api.get('/notifications/unread-count');
        setUnread(unread);
        const fresh = seen.current ? latest.filter((n) => !seen.current.has(n._id)) : [];
        for (const n of fresh.reverse().slice(-2)) toast(n.message, 'news');
        if (fresh.length) window.dispatchEvent(new Event('news'));
        seen.current = new Set([...(seen.current || []), ...latest.map((n) => n._id)]);
      } catch { /* try again next time */ }
    };
    load();
    const timer = setInterval(load, 15000);
    window.addEventListener('notifications-read', load);
    document.addEventListener('visibilitychange', load);
    return () => { clearInterval(timer); window.removeEventListener('notifications-read', load); document.removeEventListener('visibilitychange', load); };
  }, [user, toast]);

  useEffect(() => { document.title = `${unread ? `(${unread}) ` : ''}${titleFor(pathname)}`; }, [unread, pathname]);

  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => {
      if (e.key === 'Escape' || (e.type === 'pointerdown' && !menuRef.current?.contains(e.target))) setMenu(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [menu]);

  const leave = async () => {
    try {
      await logout();
      navigate('/');
      toast('Logged out');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const inside = user && !user.step;
  const links = inside ? LINKS[user.role] || [] : [];
  const tabs = inside && pathname !== '/addtocart' ? TABS[user.role] : null;
  return (
    <>
    <header className={`nav ${pathname === '/' ? 'is-home' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <div className="wrap nav-row">
        <Link to="/" aria-label="Parcel Swift home"><Logo /></Link>
        <nav id="nav-links" className={`nav-links ${open ? 'is-open' : ''}`} aria-label="Main">
          {!user && [['/how-it-works', 'How it works'], ['/prices', 'Prices'], ['/areas', 'Areas'], ['/for-sellers', 'For sellers']].map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
          {links.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
          {inside && user.role === 'admin' && ADMIN_LINKS.slice(1).map(([to, label]) => <NavLink key={to} to={to} className="only-mobile">{label}</NavLink>)}
          {inside && user.role === 'user' && <NavLink to="/claims" className="only-mobile">Claims</NavLink>}
          <NavLink to="/track">Track</NavLink>
          <NavLink to="/help">Help</NavLink>
          {user === null && <NavLink to="/login" className="only-mobile">Log in</NavLink>}
        </nav>
        <div className="nav-side">
          {user?.step && <button type="button" className="btn btn-quiet" onClick={leave}>Log out</button>}
          {user && !user.step && (
            <>
              <Link className="icon-btn bell" to="/notifications" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
                <Bell size={21} />
                {unread > 0 && <span key={unread} className="bell-count">{unread > 9 ? '9+' : unread}</span>}
              </Link>
              <div className="account" ref={menuRef}>
                <button type="button" className="account-btn" aria-expanded={menu} aria-label="Your account" onClick={() => setMenu(!menu)}>
                  <span className="avatar" aria-hidden="true">{user.name.trim()[0]?.toUpperCase()}</span>
                  <ChevronDown size={16} />
                </button>
                {menu && (
                  <div className="account-menu">
                    <p><strong>{user.name}</strong><small>{user.email}</small></p>
                    <Link to="/profile"><User size={18} /> Your account</Link>
                    {user.role !== 'agent' && <Link to="/claims"><Ticket size={18} /> Claims</Link>}
                    <button type="button" onClick={leave}><LogOut size={18} /> Log out</button>
                  </div>
                )}
              </div>
            </>
          )}
          {user === null && (
            <>
              <Link className="btn btn-quiet not-mobile" to="/login">Log in</Link>
              <Link className="btn btn-primary" to="/signup">Sign up</Link>
            </>
          )}
          <button type="button" className={`icon-btn burger ${tabs ? 'has-tabs' : ''}`} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="nav-links" onClick={() => setOpen(!open)}>
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>
    </header>
    {tabs && (
      <nav className="tabbar" aria-label="Quick links">
        {tabs.map(([to, label, Icon]) => <NavLink key={to} to={to}><Icon size={22} aria-hidden="true" />{label}</NavLink>)}
        <button type="button" aria-expanded={open} aria-controls="nav-links" onClick={() => { setOpen(!open); window.scrollTo({ top: 0 }); }}>{open ? <X size={22} /> : <Menu size={22} />}{open ? 'Close' : 'Menu'}</button>
      </nav>
    )}
    </>
  );
}

