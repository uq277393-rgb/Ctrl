import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installApiRouting } from './utils/api.ts';
import './index.css';

installApiRouting();

if (typeof window !== 'undefined') {
  if (import.meta.env.DEV && 'serviceWorker' in navigator) {
    try {
      const hadController = Boolean(navigator.serviceWorker.controller);
      void navigator.serviceWorker
        .getRegistrations()
        .then(async (registrations) => {
          if (registrations.length === 0) return;
          await Promise.all(
            registrations.map((reg) => reg.unregister().catch(() => false))
          );
          if ('caches' in window) {
            const names = await caches.keys().catch(() => []);
            await Promise.all(
              names
                .filter((n) => n.includes('workbox') || n.includes('ctrl'))
                .map((n) => caches.delete(n).catch(() => false))
            );
          }
          if (hadController) {
            try {
              const swResetKey = 'ctrl_dev_sw_reset_once';
              if (window.sessionStorage.getItem(swResetKey) !== '1') {
                window.sessionStorage.setItem(swResetKey, '1');
                window.location.reload();
              }
            } catch {
              // Ignore storage errors in restricted iframes
            }
          }
        })
        .catch(() => {});
    } catch {
      // Ignore serviceWorker access errors in restricted WebViews
    }
  }

  window.addEventListener('error', (event) => {
    try {
      const rootEl = document.getElementById('root');
      if (!rootEl || rootEl.childElementCount > 0) return;
      const box = document.createElement('div');
      box.setAttribute(
        'style',
        'min-height:100vh;background:#050B14;color:#e2e8f0;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif;'
      );
      const card = document.createElement('div');
      card.setAttribute(
        'style',
        'max-width:440px;width:100%;background:#0B1424;border:1px solid rgba(255,255,255,0.12);border-radius:16px;padding:24px;'
      );
      const title = document.createElement('h1');
      title.textContent = 'CTRL could not start';
      title.setAttribute(
        'style',
        'font-size:18px;font-weight:600;margin:0 0 8px 0;color:#fff;'
      );
      const msg = document.createElement('p');
      msg.textContent =
        event.message || 'A browser script error occurred while loading CTRL.';
      msg.setAttribute(
        'style',
        'font-size:12px;color:#cbd5e1;margin:0 0 16px 0;word-break:break-word;font-family:monospace;'
      );
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Reset Cache & Reload';
      btn.setAttribute(
        'style',
        'background:#00E5FF;color:#050B14;border:0;border-radius:10px;padding:8px 16px;font-size:12px;font-weight:600;cursor:pointer;'
      );
      btn.onclick = () => {
        const reload = () => window.location.reload();
        if ('serviceWorker' in navigator) {
          void navigator.serviceWorker
            .getRegistrations()
            .then((regs) => Promise.all(regs.map((r) => r.unregister())))
            .catch(() => {})
            .finally(reload);
        } else {
          reload();
        }
      };
      card.appendChild(title);
      card.appendChild(msg);
      card.appendChild(btn);
      box.appendChild(card);
      rootEl.appendChild(box);
    } catch {
      // Ignore fallback UI errors
    }
  });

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
