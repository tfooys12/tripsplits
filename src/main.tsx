import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';

// Tier 1 Google Maps Platform quota defense tap
(window as any).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};
const origError = console.error;
console.error = (...args: unknown[]) => {
  origError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

// Register service worker for PWA support
registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log('TripSplit update available.');
  },
  onOfflineReady() {
    console.log('TripSplit is ready for offline caching.');
  },
});

createRoot(document.getElementById('root')!).render(<App />);
