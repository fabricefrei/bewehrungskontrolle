import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Schriften lokal einbinden (Icons: styles/icons.css, generiert), damit die App offline auf der Baustelle vollständig aussieht
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-ext-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-ext-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-ext-600.css';
import './styles/nocturne.css';
import './styles/app.css';
import './styles/icons.css';
import { applyTheme } from './styles/themes';
import { ToastProvider } from './ui/Toast';
import { Fenster } from './Fenster';

applyTheme('dunkel');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <Fenster />
    </ToastProvider>
  </StrictMode>,
);
