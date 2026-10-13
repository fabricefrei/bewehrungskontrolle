import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Schriften und Icons lokal einbinden, damit die App offline auf der Baustelle vollständig aussieht
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@phosphor-icons/web/regular';
import './styles/nocturne.css';
import './styles/app.css';
import { applyTheme } from './styles/themes';
import { ToastProvider } from './ui/Toast';
import App from './App';

applyTheme('dunkel');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
);
