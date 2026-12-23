import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/hanken-grotesk/wght.css';
import '@fontsource-variable/hanken-grotesk/wght-italic.css';
import './styles.css';
import App from './App';

// Older versions kept the login token where any script could read it. Clear it out.
for (const key of ['token', 'role', 'userId', 'user']) localStorage.removeItem(key);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
