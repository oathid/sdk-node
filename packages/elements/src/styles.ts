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
  max-inline-size: 26rem;
  margin-inline: auto;
  margin-block: 0;
  padding: 2rem;
  background: ${v('color-surface')};
  border: 1px solid ${v('color-border-subtle')};
  border-radius: calc(${v('radius')} * 2);
}
.oathid-root .oathid-logo { display: block; block-size: 2.5rem; inline-size: auto; max-inline-size: 12rem; object-fit: contain; object-position: left; margin-block: 0 1.5rem; margin-inline: 0; }
.oathid-root[dir="rtl"] .oathid-logo, [dir="rtl"] .oathid-root .oathid-logo { object-position: right; }
.oathid-root .oathid-title { margin-block: 0 1.5rem; margin-inline: 0; font-size: 1.5rem; line-height: 1.25; font-weight: 650; }
.oathid-root .oathid-title:focus { outline: none; }
.oathid-root .oathid-title:focus-visible { outline: 3px solid ${v('color-focus')}; outline-offset: 2px; }
.oathid-root form { display: flex; flex-direction: column; gap: 1rem; margin: 0; }
.oathid-root .oathid-field { display: flex; flex-direction: column; gap: 0.375rem; }
.oathid-root .oathid-field label { font-weight: 600; }
.oathid-root .oathid-field-hint { margin: 0; color: ${v('color-muted')}; font-size: 0.9375rem; }
.oathid-root .oathid-field input[readonly] { background: ${v('color-background')}; }
.oathid-root .oathid-button.oathid-reveal { align-self: flex-start; inline-size: auto; min-block-size: 2.25rem; padding-block: 0.25rem; font-weight: 500; }
.oathid-root .oathid-reveal[aria-pressed="true"] { color: ${v('color-primary-contrast')}; background: ${v('color-primary')}; }
.oathid-root .oathid-required { font-weight: 400; color: ${v('color-muted')}; }
.oathid-root .oathid-check { flex-direction: row; align-items: flex-start; gap: 0.5rem; }
.oathid-root .oathid-check label { font-weight: 400; }
.oathid-root input[type="text"], .oathid-root input[type="email"], .oathid-root input[type="tel"],
.oathid-root input[type="password"], .oathid-root input[type="number"], .oathid-root input:not([type]) {
  inline-size: 100%;
  min-block-size: 2.75rem;
  padding-block: 0.5rem;
  padding-inline: 0.75rem;
  font: inherit;
  color: ${v('color-text')};
  background: ${v('color-surface')};
  border: 1px solid ${v('color-border')};
  border-radius: ${v('radius')};
}
.oathid-root input[type="checkbox"] { inline-size: 1.5rem; block-size: 1.5rem; margin: 0; accent-color: ${v('color-primary')}; flex: none; }
.oathid-root input[aria-invalid="true"] { border-color: ${v('color-error')}; border-width: 2px; }
.oathid-root .oathid-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 100%;
  min-block-size: 2.75rem;
  padding-block: 0.5rem;
  padding-inline: 1rem;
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
.oathid-root .oathid-scopes { margin: 0; padding-block: 0; padding-inline: 1.25rem 0; display: flex; flex-direction: column; gap: 0.375rem; overflow-wrap: anywhere; }
.oathid-root .oathid-messages:empty, .oathid-root .oathid-field-messages:empty { display: none; }
.oathid-root .oathid-messages { display: flex; flex-direction: column; gap: 0.5rem; margin-block: 0 1rem; margin-inline: 0; }
.oathid-root .oathid-message { margin: 0; padding-block: 0.75rem; padding-inline: 1rem; border-radius: ${v('radius')}; border: 1px solid ${v('color-border')}; }
.oathid-root .oathid-message-error { color: ${v('color-error')}; border-color: ${v('color-error')}; background: ${v('color-error-surface')}; }
.oathid-root .oathid-message-success { color: ${v('color-success')}; border-color: ${v('color-success')}; background: ${v('color-success-surface')}; }
.oathid-root .oathid-field-messages { margin: 0; padding: 0; list-style: none; color: ${v('color-error')}; font-size: 0.9375rem; }
.oathid-root .oathid-field-messages .oathid-message-info { color: ${v('color-muted')}; }
.oathid-root .oathid-divider { display: flex; align-items: center; gap: 0.75rem; color: ${v('color-muted')}; }
.oathid-root .oathid-trace { margin-block: 1rem 0; margin-inline: 0; font-size: 0.875rem; color: ${v('color-muted')}; word-break: break-all; }
.oathid-root .oathid-actions { display: flex; flex-direction: column; gap: 0.75rem; margin-block-start: 1.5rem; }
.oathid-root .oathid-image { display: flex; flex-direction: column; align-items: center; gap: 0.75rem; margin: 0; }
.oathid-root .oathid-image img {
  display: block; max-inline-size: 100%; block-size: auto; padding: 0.75rem;
  background: #ffffff; border: 1px solid ${v('color-border-subtle')}; border-radius: ${v('radius')};
}
.oathid-root .oathid-image-value { display: flex; flex-direction: column; gap: 0.375rem; inline-size: 100%; }
.oathid-root .oathid-image-value code, .oathid-root .oathid-values {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 1rem;
  overflow-wrap: anywhere; word-break: break-all;
}
.oathid-root .oathid-image-value code {
  display: block; padding-block: 0.5rem; padding-inline: 0.75rem; letter-spacing: 0.08em;
  background: ${v('color-background')}; border: 1px solid ${v('color-border')}; border-radius: ${v('radius')};
}
/* The links of the connections (redirect nodes). In the step "connection", the link is the primary action. */
.oathid-root .oathid-providers { display: flex; flex-direction: column; gap: 0.75rem; }
.oathid-root .oathid-providers[data-primary="true"] .oathid-redirect { color: ${v('color-primary-contrast')}; background: ${v('color-primary')}; }
.oathid-root .oathid-alt-action { margin-block: 1rem 0; margin-inline: 0; text-align: center; }
.oathid-root .oathid-alt-action a { display: inline-block; min-block-size: 1.5rem; padding-block: 0.125rem; padding-inline: 0; }
.oathid-root .oathid-text-values { display: flex; flex-direction: column; gap: 0.5rem; }
.oathid-root .oathid-values {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); gap: 0.25rem 1rem;
  margin: 0; padding-block: 0.5rem; padding-inline: 0.75rem; list-style: none; letter-spacing: 0.04em;
  background: ${v('color-background')}; border: 1px solid ${v('color-border')}; border-radius: ${v('radius')};
}
.oathid-root .oathid-values li { unicode-bidi: isolate; }
.oathid-root .oathid-legal { margin-block: 1.5rem 0; margin-inline: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; font-size: 0.875rem; }
.oathid-root .oathid-legal a { display: inline-block; min-block-size: 1.5rem; padding-block: 0.125rem; padding-inline: 0; color: ${v('color-muted')}; }
.oathid-root.oathid-account .oathid-card { max-inline-size: 36rem; }
.oathid-root .oathid-section { display: flex; flex-direction: column; gap: 1rem; padding-block: 1.5rem 0; margin-block: 1.5rem 0; border-block-start: 1px solid ${v('color-border-subtle')}; }
.oathid-root .oathid-section-title { margin: 0; font-size: 1.125rem; line-height: 1.3; font-weight: 650; }
.oathid-root .oathid-section-title:focus { outline: none; }
.oathid-root .oathid-section-title:focus-visible { outline: 3px solid ${v('color-focus')}; outline-offset: 2px; }
.oathid-root .oathid-section .oathid-messages { margin: 0; }
.oathid-root .oathid-sessions, .oathid-root .oathid-devices { display: flex; flex-direction: column; gap: 0.75rem; margin: 0; padding: 0; list-style: none; }
.oathid-root .oathid-session, .oathid-root .oathid-device {
  display: flex; flex-direction: column; gap: 0.25rem; padding-block: 0.75rem; padding-inline: 1rem;
  border: 1px solid ${v('color-border-subtle')}; border-radius: ${v('radius')}; overflow-wrap: anywhere;
}
.oathid-root .oathid-session .oathid-button, .oathid-root .oathid-device .oathid-button { margin-block-start: 0.5rem; }
.oathid-root .oathid-session-device, .oathid-root .oathid-device-name { margin: 0; font-weight: 600; }
.oathid-root .oathid-device-confirm {
  display: flex; flex-direction: column; margin-block-start: 0.5rem; padding-block: 0.75rem; padding-inline: 0.75rem;
  border: 1px solid ${v('color-border')}; border-radius: ${v('radius')};
}
.oathid-root .oathid-device-confirm-text:focus { outline: none; }
.oathid-root .oathid-device-confirm-text:focus-visible { outline: 3px solid ${v('color-focus')}; outline-offset: 2px; }
.oathid-root .oathid-badge {
  align-self: flex-start; margin: 0; padding-block: 0.125rem; padding-inline: 0.5rem; font-size: 0.875rem; font-weight: 600;
  color: ${v('color-success')}; background: ${v('color-success-surface')}; border: 1px solid ${v('color-success')}; border-radius: ${v('radius')};
}
.oathid-root .oathid-visually-hidden {
  position: absolute !important; inline-size: 1px; block-size: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}
@media (forced-colors: active) {
  .oathid-root .oathid-card, .oathid-root .oathid-message, .oathid-root .oathid-image-value code, .oathid-root .oathid-values,
  .oathid-root .oathid-session, .oathid-root .oathid-device, .oathid-root .oathid-device-confirm,
  .oathid-root .oathid-badge { border: 1px solid CanvasText; }
  .oathid-root .oathid-section-title:focus-visible, .oathid-root .oathid-device-confirm-text:focus-visible { outline: 3px solid Highlight; }
  .oathid-root .oathid-button { border: 2px solid ButtonText; forced-color-adjust: auto; }
  .oathid-root .oathid-reveal[aria-pressed="true"] { forced-color-adjust: none; color: HighlightText; background: Highlight; border-color: Highlight; }
  .oathid-root input[aria-invalid="true"] { border: 2px solid Mark; }
  .oathid-root input:focus-visible, .oathid-root button:focus-visible, .oathid-root a:focus-visible,
  .oathid-root .oathid-title:focus-visible { outline: 3px solid Highlight; }
}
@media (prefers-reduced-motion: reduce) {
  .oathid-root *, .oathid-root *::before, .oathid-root *::after {
    animation: none !important; transition: none !important; scroll-behavior: auto !important;
  }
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
