import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/bungee/400.css';
import '@fontsource/sora/400.css';
import '@fontsource/sora/500.css';
import '@fontsource/sora/600.css';
import '@fontsource/sora/700.css';
import '@fontsource/pacifico/latin-400.css';
import '@fontsource/righteous/latin-400.css';
import '@fontsource/shrikhand/latin-400.css';
import '@fontsource/permanent-marker/latin-400.css';
import '@fontsource/audiowide/latin-400.css';
import '@fontsource/bebas-neue/latin-400.css';
import './index.css';
import { applyTheme, followThemeChanges, savedThemeId } from './app/themes';
import { requestPersistentStorage } from './app/online';
import App from './App';
import { startUpdates } from './app/registerUpdates';

// Paint the chosen theme before the first frame (no flash of the default colors).
applyTheme(savedThemeId(), false);
followThemeChanges();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

void requestPersistentStorage();
startUpdates();
