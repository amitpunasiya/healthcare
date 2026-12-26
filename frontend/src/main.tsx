import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/pages.css'
import App from './App.tsx'
import { installFormValidationAlerts } from './utils/formValidationAlert'

installFormValidationAlerts();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Register CarePulse PWA Service Worker
if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(
      (reg) => {
        reg.update().catch(() => {});
        console.log('[CarePulse PWA] Service worker registered successfully:', reg.scope);
      },
      (err) => {
        console.warn('[CarePulse PWA] Service worker registration failed:', err);
      }
    );
  });
}
