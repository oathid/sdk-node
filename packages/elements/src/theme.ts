import type { Theme } from '@oathid/flow';

/** The default design tokens. Each token is a CSS custom property with the prefix `--oathid-`. */
export const DEFAULT_TOKENS: Readonly<Record<string, string>> = {
  'color-primary': '#1d4ed8',
  'color-primary-contrast': '#ffffff',
  'color-text': '#111827',
  'color-muted': '#4b5563',
  'color-background': '#f3f4f6',
  'color-surface': '#ffffff',
  'color-border': '#6b7280',
  'color-error': '#b91c1c',
  'color-focus': '#1d4ed8',
  'font-family': 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  'font-size': '1rem',
  radius: '0.375rem',
};

const NAME = /^[a-z0-9-]+$/;

/* Make a CSS property name from a token path, for example "color.primary" to "color-primary". */
function tokenName(path: string): string | undefined {
  const name = path
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[._\s/]+/g, '-')
    .toLowerCase();
  return NAME.test(name) ? name : undefined;
}

/* Accept only short values without characters that start a new declaration or a block. */
function tokenValue(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 300 || /[;{}<>]|url\(|expression\(/i.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Convert the tokens of a theme document to CSS custom properties.
 * Nested objects make a path: `{ color: { primary: "#000" } }` gives `--oathid-color-primary`.
 * A token object with a `value` member (Design Tokens format) gives that value.
 */
export function themeToCssProperties(theme: Theme | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (prefix: string, value: unknown) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const record = value as Record<string, unknown>;
      if ('value' in record || '$value' in record) {
        walk(prefix, record.$value ?? record.value);
        return;
      }
      for (const [key, child] of Object.entries(record)) {
        walk(prefix ? `${prefix}.${key}` : key, child);
      }
      return;
    }
    const name = tokenName(prefix);
    const css = tokenValue(value);
    if (name && css !== undefined) {
      out[`--oathid-${name}`] = css;
    }
  };
  walk('', theme?.tokens ?? {});
  return out;
}

/** Apply the tokens of a theme to an element as CSS custom properties. Returns the names that it set. */
export function applyTheme(target: HTMLElement, theme: Theme | null | undefined): string[] {
  const properties = themeToCssProperties(theme);
  for (const [name, value] of Object.entries(properties)) {
    target.style.setProperty(name, value);
  }
  return Object.keys(properties);
}

/** Return the CSS text of the default tokens, for a `:root` rule. */
export function defaultTokensCss(selector = ':root'): string {
  const lines = Object.entries(DEFAULT_TOKENS).map(([name, value]) => `  --oathid-${name}: ${value};`);
  return `${selector} {\n${lines.join('\n')}\n}`;
}
