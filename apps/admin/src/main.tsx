import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { applyLocaleToDocument } from './i18n';
import '@oathid/theme/tokens.css';
import './styles.css';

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
