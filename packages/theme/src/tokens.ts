/**
 * The design tokens of OathId. Each token is the CSS custom property `--oathid-{name}`.
 * The colors have a contrast of WCAG 2.2 level AA. The unit tests examine each pair.
 * `src/css/tokens.css` has the same values. A unit test makes sure that they agree.
 */

/** The tokens for the light mode, and the tokens that are not colors. */
export const DEFAULT_TOKENS: Readonly<Record<string, string>> = {
  'color-primary': '#1d4ed8',
  'color-primary-contrast': '#ffffff',
  'color-text': '#111827',
  'color-muted': '#4b5563',
  'color-background': '#f3f4f6',
  'color-surface': '#ffffff',
  'color-border': '#6b7280',
  'color-border-subtle': '#d1d5db',
  'color-error': '#b91c1c',
  'color-error-surface': '#fef2f2',
  'color-success': '#166534',
  'color-success-surface': '#f0fdf4',
  'color-focus': '#1d4ed8',
  'font-family': 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  'font-family-mono': 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  'font-size': '1rem',
  'line-height': '1.5',
  radius: '0.375rem',
  'space-1': '0.25rem',
  'space-2': '0.5rem',
  'space-3': '0.75rem',
  'space-4': '1rem',
  'space-6': '1.5rem',
  'space-8': '2rem',
};

/** The color tokens for the dark mode. Other tokens keep their default values. */
export const DARK_TOKENS: Readonly<Record<string, string>> = {
  'color-primary': '#93c5fd',
  'color-primary-contrast': '#0b1220',
  'color-text': '#f9fafb',
  'color-muted': '#d1d5db',
  'color-background': '#111827',
  'color-surface': '#1f2937',
  'color-border': '#9ca3af',
  'color-border-subtle': '#374151',
  'color-error': '#fca5a5',
  'color-error-surface': '#450a0a',
  'color-success': '#86efac',
  'color-success-surface': '#052e16',
  'color-focus': '#93c5fd',
};

/** Return CSS declarations for tokens, for example `--oathid-radius: 0.375rem;`. */
export function tokenDeclarations(tokens: Readonly<Record<string, string>>, indent = '  '): string {
  return Object.entries(tokens)
    .map(([name, value]) => `${indent}--oathid-${name}: ${value};`)
    .join('\n');
}

/** Return the CSS text of the default tokens, for a `:root` rule. */
export function defaultTokensCss(selector = ':root'): string {
  return `${selector} {\n${tokenDeclarations(DEFAULT_TOKENS)}\n}`;
}
