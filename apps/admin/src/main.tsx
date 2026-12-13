import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { applyLocaleToDocument, registerTestLocales } from './i18n';
import '@oathid/theme/tokens.css';
import './styles.css';

/* Only test and development builds register the test locales (VITE_OATHID_PSEUDO_LOCALES). */
if (import.meta.env.VITE_OATHID_PSEUDO_LOCALES === '1') {
  const { pseudoLocales } = await import('../../../test/ui/pseudo-locales');
  registerTestLocales(pseudoLocales);
}

applyLocaleToDocument();

const root = document.getElementById('root');
if (!root) {
  throw new Error('The root element is missing.');
}
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
