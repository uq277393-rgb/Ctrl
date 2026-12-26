import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installApiRouting } from './utils/api.ts';
import './index.css';

installApiRouting();

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const guardKey = 'ctrl_preload_reload_once';
      if (window.sessionStorage.getItem(guardKey) === '1') {
        return;
      }
      window.sessionStorage.setItem(guardKey, '1');
      event.preventDefault();
      const reloadNow = () => window.location.reload();
      if ('caches' in window) {
        void caches
          .keys()
          .then((names) =>
            Promise.all(
              names
                .filter((n) => n.includes('workbox') || n.includes('ctrl'))
                .map((n) => caches.delete(n))
            )
          )
          .catch(() => {})
          .finally(reloadNow);
      } else {
        reloadNow();
      }
    } catch {
      // Ignore storage or cache errors in restricted WebViews
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
