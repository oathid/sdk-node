/**
 * A theme to apply, for example a `ThemeDocument` of the Flow API. Only `tokens` is used.
 * A theme document has flat tokens. Nested tokens and the Design Tokens format
 * (`{ "value": ... }`) are also accepted.
 */
export interface ThemeInput {
  tokens?: Record<string, unknown>;
  [key: string]: unknown;
}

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

/** Convert the tokens of a theme to CSS custom properties. Values that are not safe are ignored. */
export function themeToCssProperties(theme: ThemeInput | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (prefix: string, value: unknown): void => {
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

export interface ApplyThemeOptions {
  /**
   * The color mode of the target. A theme document of release 0.1 has one set of colors,
   * for the light mode. In the dark mode, the color tokens of the theme do not apply,
   * thus the dark tokens of OathID keep the contrast of WCAG 2.2 level AA. The other
   * tokens, for example the fonts and the radius, apply in the two modes.
   */
  mode?: 'light' | 'dark';
}

const COLOR = /^--oathid-color-/;

/**
 * Apply the tokens of a theme as CSS custom properties.
 * The default target is the document root. Returns the names of the properties that it set.
 */
export function applyTheme(
  theme: ThemeInput | null | undefined,
  target: HTMLElement | undefined = globalThis.document?.documentElement,
  options: ApplyThemeOptions = {},
): string[] {
  if (!target) {
    return [];
  }
  const properties = themeToCssProperties(theme);
  const set: string[] = [];
  for (const [name, value] of Object.entries(properties)) {
    if (options.mode === 'dark' && COLOR.test(name)) {
      target.style.removeProperty(name);
      continue;
    }
    target.style.setProperty(name, value);
    set.push(name);
  }
  return set;
}

/**
 * Return the color mode of an element: the attribute data-oathid-theme of the element or of
 * a parent, else the color scheme of the system.
 */
export function colorMode(element?: Element | null): 'light' | 'dark' {
  const chosen = element?.closest('[data-oathid-theme]')?.getAttribute('data-oathid-theme');
  if (chosen === 'light' || chosen === 'dark') {
    return chosen;
  }
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
