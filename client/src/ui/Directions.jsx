// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Navigation } from 'lucide-react';
import Sheet from './Sheet';

// Plain links that open the maps app already on the phone. They use no maps account of ours, so they cost nothing.
const q = encodeURIComponent;
const isAndroid = () => /android/i.test(navigator.userAgent);
const isApple = () => /iphone|ipad|macintosh/i.test(navigator.userAgent);

// Google's link takes a limited number of stops, so long routes are split into parts
export function googleRoute(addresses) {
  const parts = [];
  for (let i = 0; i < addresses.length; i += 9) {
    const chunk = addresses.slice(i, i + 9);
    const via = chunk.slice(0, -1);
    parts.push(`https://www.google.com/maps/dir/?api=1&travelmode=two-wheeler&destination=${q(chunk.at(-1))}${via.length ? `&waypoints=${via.map(q).join('%7C')}` : ''}`);
  }
  return parts;
}

export default function Directions({ to, label = 'Directions', kind = 'quiet' }) {
  const [open, setOpen] = useState(false);
  const apps = [
    ['Google Maps', `https://www.google.com/maps/dir/?api=1&destination=${q(to)}`],
    ...(isAndroid() ? [['Another maps app on this phone', `geo:0,0?q=${q(to)}`]] : []),
    ...(isApple() ? [['Apple Maps', `https://maps.apple.com/?daddr=${q(to)}`]] : []),
    ['OpenStreetMap', `https://www.openstreetmap.org/search?query=${q(to)}`],
  ];
  return (
    <>
      <button type="button" className={`btn btn-${kind}`} onClick={() => setOpen(true)}><Navigation size={18} /> {label}</button>
      {open && (
        <Sheet title="Open in" intro={to} onClose={() => setOpen(false)}>
          <div className="choices">
            {apps.map(([name, href]) => <a key={name} href={href} target={href.startsWith('geo') ? undefined : '_blank'} rel="noopener noreferrer" onClick={() => setOpen(false)}>{name}</a>)}
          </div>
        </Sheet>
      )}
    </>
  );
}
