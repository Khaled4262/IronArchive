import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './ui/App';
import { DataProvider } from './ui/data';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { ToastProvider } from './ui/toast';
import './index.css';

// Asks the browser not to clear this data when the device runs low on space.
void navigator.storage?.persist?.();

// A new version takes over on its own. Every change is already saved, so reloading loses nothing.
if (navigator.serviceWorker?.controller)
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <HashRouter>
        <DataProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </DataProvider>
      </HashRouter>
    </ErrorBoundary>
  </StrictMode>,
);
