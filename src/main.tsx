import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

window.addEventListener('error', (e) => {
  if (
    e.message === 'ResizeObserver loop limit exceeded' ||
    e.message === 'ResizeObserver loop completed with undelivered notifications.' ||
    e.message?.includes('Failed to fetch')
  ) {
    e.stopImmediatePropagation();
    e.preventDefault();
  }
});

window.addEventListener('unhandledrejection', (event) => {
  const reasonMsg = event.reason?.message || String(event.reason || '');
  if (
    reasonMsg.includes('Failed to fetch') ||
    reasonMsg.includes('NetworkError') ||
    reasonMsg.includes('Load failed') ||
    event.reason?.name === 'TypeError'
  ) {
    // Gracefully handle transient network dropouts / server restarts in background polling
    event.stopImmediatePropagation();
    event.preventDefault();
  }
}, true);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
