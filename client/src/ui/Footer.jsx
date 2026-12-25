// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Link, useLocation } from 'react-router-dom';
import { OWNER, PAGES } from '../lib/seo';
import { useSite } from '../lib/site';
import { Logo } from './Nav';

// On every public page, so people and search engines can reach all the others from any of them
export default function Footer() {
  const { site } = useSite();
  const { pathname } = useLocation();
  if (!PAGES[pathname]) return null;
  const Links = ({ items }) => <ul>{items.map(([to, label]) => <li key={to}><Link to={to}>{label}</Link></li>)}</ul>;
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-brand">
          <Logo />
          <p>Parcel delivery in Vadodara, Gujarat</p>
          {site?.supportPhone && <a href={`tel:${site.supportPhone.replace(/[^\d+]/g, '')}`}>{site.supportPhone}</a>}
          {site?.supportEmail && <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>}
          <p>© {new Date().getFullYear()} {OWNER.name}. All rights reserved.</p>
        </div>
        <Links items={[['/how-it-works', 'How it works'], ['/prices', 'Prices'], ['/areas', 'Areas we serve'], ['/for-sellers', 'For home sellers and shops']]} />
        <Links items={[['/track', 'Track a parcel'], ['/items', 'What you can send'], ['/help', 'Help']]} />
        <Links items={[['/about', 'About'], ['/terms', 'Terms'], ['/privacy', 'Privacy']]} />
      </div>
    </footer>
  );
}
