// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { X } from 'lucide-react';
import { install, useInstallOffer } from '../lib/install';
import { Button } from './bits';

const KEY = 'install-later';
const later = () => { try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < 14 * 864e5; } catch { return false; } };

export default function Install() {
  const offer = useInstallOffer();
  const [hidden, setHidden] = useState(later);
  const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const iphone = /iphone|ipad/i.test(navigator.userAgent);
  if (hidden || installed || (!offer && !iphone)) return null;
  const close = () => { try { localStorage.setItem(KEY, Date.now()); } catch { /* only a preference */ } setHidden(true); };
  return (
    <div className="install">
      <img src="/icon-192.png" alt="" width="44" height="44" />
      <p><strong>Keep Parcel Swift on your phone</strong><small>{iphone ? 'Tap the Share button, then "Add to Home Screen"' : 'Opens like an app. Nothing to download from a store.'}</small></p>
      {offer && <Button onClick={install}>Install</Button>}
      <button type="button" className="icon-btn" aria-label="Not now" onClick={close}><X size={18} /></button>
    </div>
  );
}
