import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Handle dynamic Vite chunk loading errors on new production deployments
window.addEventListener('vite:preloadError', (event) => {
  console.warn('Vite preload error detected, reloading fresh app bundle...', event);
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
