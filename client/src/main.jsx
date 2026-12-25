// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/hanken-grotesk/wght.css';
import '@fontsource-variable/hanken-grotesk/wght-italic.css';
import './styles.css';
import './lib/install';
import App from './App';

// Older versions kept the login token where any script could read it. Clear it out.
for (const key of Object.keys(localStorage)) {
  if (/^(token|role|userId|user|savedAddresses.*)$/.test(key)) localStorage.removeItem(key);
}

// After a new version goes live, tabs that are still open ask for files that no longer exist.
// Reload once to get the new version.
window.addEventListener('vite:preloadError', (e) => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('reloaded') || 0) < 30000) return;
    sessionStorage.setItem('reloaded', Date.now());
  } catch { return; }
  e.preventDefault();
  window.location.reload();
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
