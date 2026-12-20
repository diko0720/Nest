import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './i18n';
import './styles/tokens.css';
import './styles/app.css';
import App from './App';
import { VaultProvider } from './state/VaultContext';
import { ToastProvider } from './state/ToastContext';

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <VaultProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </VaultProvider>
  </StrictMode>,
);
