// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useSyncExternalStore } from 'react';

// Chrome and Edge offer installing through an event that has to be kept until someone taps the button.
let offer = null;
const listeners = new Set();
const tell = () => listeners.forEach((l) => l());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; tell(); });
  window.addEventListener('appinstalled', () => { offer = null; tell(); });
}
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const useInstallOffer = () => useSyncExternalStore(subscribe, () => offer, () => null);
export async function install() {
  const e = offer;
  offer = null;
  await e?.prompt();
  tell();
}
