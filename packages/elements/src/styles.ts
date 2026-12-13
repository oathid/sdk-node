import { DEFAULT_TOKENS } from '@oathid/theme';

/*
 * The components render into the light DOM. Thus browser autofill, password managers
 * and passkey autofill operate as on a normal page, and a page can change each style.
 * This style sheet goes into the document one time. Each rule starts with `.oathid-root`.
 */
const tokenDefaults = Object.entries(DEFAULT_TOKENS)
  .map(([name, value]) => `--oathid-${name}-default: ${value};`)
  .join('\n  ');

const v = (name: string) => `var(--oathid-${name}, var(--oathid-${name}-default))`;

export const STYLES = `
.oathid-root {
  ${tokenDefaults}
  display: block;
  box-sizing: border-box;
  color: ${v('color-text')};
  font-family: ${v('font-family')};
  font-size: ${v('font-size')};
  line-height: 1.5;
}
.oathid-root *, .oathid-root *::before, .oathid-root *::after { box-sizing: inherit; }
.oathid-root .oathid-card {
  max-width: 26rem;
  margin: 0 auto;
  padding: 2rem;
  background: ${v('color-surface')};
  border: 1px solid ${v('color-border-subtle')};
  border-radius: calc(${v('radius')} * 2);
}
.oathid-root .oathid-logo { display: block; max-height: 3rem; max-width: 12rem; margin: 0 0 1.5rem; }
.oathid-root .oathid-title { margin: 0 0 1.5rem; font-size: 1.5rem; line-height: 1.25; font-weight: 650; }
.oathid-root .oathid-title:focus { outline: none; }
.oathid-root .oathid-title:focus-visible { outline: 3px solid ${v('color-focus')}; outline-offset: 2px; }
.oathid-root form { display: flex; flex-direction: column; gap: 1rem; margin: 0; }
.oathid-root .oathid-field { display: flex; flex-direction: column; gap: 0.375rem; }
.oathid-root .oathid-field label { font-weight: 600; }
.oathid-root .oathid-required { font-weight: 400; color: ${v('color-muted')}; }
.oathid-root .oathid-check { flex-direction: row; align-items: flex-start; gap: 0.5rem; }
.oathid-root .oathid-check label { font-weight: 400; }
.oathid-root input[type="text"], .oathid-root input[type="email"], .oathid-root input[type="tel"],
.oathid-root input[type="password"], .oathid-root input[type="number"], .oathid-root input:not([type]) {
  width: 100%;
  min-height: 2.75rem;
  padding: 0.5rem 0.75rem;
  font: inherit;
  color: ${v('color-text')};
  background: ${v('color-surface')};
  border: 1px solid ${v('color-border')};
  border-radius: ${v('radius')};
}
.oathid-root input[type="checkbox"] { width: 1.5rem; height: 1.5rem; margin: 0; accent-color: ${v('color-primary')}; flex: none; }
.oathid-root input[aria-invalid="true"] { border-color: ${v('color-error')}; border-width: 2px; }
.oathid-root .oathid-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.5rem 1rem;
  font: inherit;
  font-weight: 600;
  border-radius: ${v('radius')};
  border: 1px solid ${v('color-primary')};
  cursor: pointer;
  text-decoration: none;
}
.oathid-root .oathid-button-primary { color: ${v('color-primary-contrast')}; background: ${v('color-primary')}; }
.oathid-root .oathid-button-secondary { color: ${v('color-primary')}; background: ${v('color-surface')}; }
.oathid-root .oathid-button[aria-disabled="true"] { cursor: progress; opacity: 0.85; }
.oathid-root input:focus-visible, .oathid-root button:focus-visible, .oathid-root a:focus-visible {
  outline: 3px solid ${v('color-focus')};
  outline-offset: 2px;
}
.oathid-root a { color: ${v('color-primary')}; text-underline-offset: 0.15em; }
.oathid-root .oathid-text { margin: 0; }
.oathid-root .oathid-messages:empty, .oathid-root .oathid-field-messages:empty { display: none; }
.oathid-root .oathid-messages { display: flex; flex-direction: column; gap: 0.5rem; margin: 0 0 1rem; }
.oathid-root .oathid-message { margin: 0; padding: 0.75rem 1rem; border-radius: ${v('radius')}; border: 1px solid ${v('color-border')}; }
.oathid-root .oathid-message-error { color: ${v('color-error')}; border-color: ${v('color-error')}; background: ${v('color-error-surface')}; }
.oathid-root .oathid-message-success { color: ${v('color-success')}; border-color: ${v('color-success')}; background: ${v('color-success-surface')}; }
.oathid-root .oathid-field-messages { margin: 0; padding: 0; list-style: none; color: ${v('color-error')}; font-size: 0.9375rem; }
.oathid-root .oathid-field-messages .oathid-message-info { color: ${v('color-muted')}; }
.oathid-root .oathid-divider { display: flex; align-items: center; gap: 0.75rem; color: ${v('color-muted')}; }
.oathid-root .oathid-trace { margin: 1rem 0 0; font-size: 0.875rem; color: ${v('color-muted')}; word-break: break-all; }
.oathid-root .oathid-actions { display: flex; flex-direction: column; gap: 0.75rem; margin-top: 1.5rem; }
.oathid-root .oathid-legal { margin: 1.5rem 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; font-size: 0.875rem; }
.oathid-root .oathid-legal a { display: inline-block; min-height: 1.5rem; padding: 0.125rem 0; color: ${v('color-muted')}; }
.oathid-root .oathid-visually-hidden {
  position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}
`;

const STYLE_ID = 'oathid-elements-styles';
const installed = new WeakSet<Document>();

/**
 * Add the style sheet of the components to a document, one time.
 * A constructed style sheet is used when the browser has them, thus a strict
 * Content Security Policy without 'unsafe-inline' for styles can apply.
 */
export function installStyles(doc: Document | undefined = globalThis.document): void {
  if (!doc || installed.has(doc) || doc.getElementById(STYLE_ID)) {
    return;
  }
  installed.add(doc);
  const view = doc.defaultView as (Window & typeof globalThis) | null;
  if (view && 'adoptedStyleSheets' in doc && typeof view.CSSStyleSheet === 'function' && 'replaceSync' in view.CSSStyleSheet.prototype) {
    try {
      const sheet = new view.CSSStyleSheet();
      sheet.replaceSync(STYLES);
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
      return;
    } catch {
      /* Use a style element. */
    }
  }
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLES;
  doc.head.appendChild(style);
}
