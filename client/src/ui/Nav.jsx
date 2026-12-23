import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, LogOut, Menu, User, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useFeedback } from './feedback';
import { api } from '../lib/api';

const LINKS = {
  user: [['/UserDashboard', 'Overview'], ['/addtocart', 'Send a parcel'], ['/cart', 'My deliveries']],
  agent: [['/AgentDashboard', 'Find jobs'], ['/agent-deliveries', 'My deliveries']],
  admin: [
    ['/AdminDashboard', 'All deliveries'],
    ['/adminassigndelivery', 'Assign'],
    ['/agentmonitor', 'Agents'],
    ['/admin/users', 'People'],
  ],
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

  useEffect(() => {
    if (!user || user.step) return setUnread(0);
    const load = () => !document.hidden && api.get('/notifications/unread-count').then((r) => setUnread(r.unread), () => {});
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener('notifications-read', load);
    return () => { clearInterval(timer); window.removeEventListener('notifications-read', load); };
  }, [user, pathname]);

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

  const links = user && !user.step ? LINKS[user.role] || [] : [];
  return (
    <header className={`nav ${pathname === '/' ? 'is-home' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <div className="wrap nav-row">
        <Link to="/" aria-label="Parcel Swift home"><Logo /></Link>
        <nav id="nav-links" className={`nav-links ${open ? 'is-open' : ''}`} aria-label="Main">
          {links.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
          <NavLink to="/track">Track</NavLink>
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
          <button type="button" className="icon-btn burger" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="nav-links" onClick={() => setOpen(!open)}>
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>
    </header>
  );
}

