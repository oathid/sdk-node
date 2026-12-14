/**
 * A theme to apply, for example a `ThemeDocument` of the Flow API. Only `tokens` and
 * `tokens_dark` are used. A theme document has flat tokens. Nested tokens and the Design
 * Tokens format (`{ "value": ... }`) are also accepted.
 */
export interface ThemeInput {
  /** The tokens for the light mode, and the tokens that are not colors. */
  tokens?: Record<string, unknown>;
  /**
   * The color tokens for the dark mode, with the same names as `tokens`. If the theme has
   * no dark set, the dark colors of OathID apply in the dark mode.
   */
  tokens_dark?: Record<string, unknown> | null;
  [key: string]: unknown;
}

/** The color mode of a theme: `light` or `dark`. */
export type ColorMode = 'light' | 'dark';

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

/* Convert a set of tokens to CSS custom properties. Values that are not safe are ignored. */
function tokensToCssProperties(tokens: unknown): Record<string, string> {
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
  walk('', tokens ?? {});
  return out;
}

const COLOR = /^--oathid-color-/;

/**
 * Convert the tokens of a theme to CSS custom properties for a color mode. Values that are
 * not safe are ignored.
 *
 * - In the light mode (the default), the result has all tokens of `tokens`.
 * - In the dark mode, the result has the tokens of `tokens` that are not colors, and the
 *   color tokens of `tokens_dark`. A color token that is not in `tokens_dark` is not in the
 *   result, thus the dark value of OathID applies.
 */
export function themeToCssProperties(theme: ThemeInput | null | undefined, mode: ColorMode = 'light'): Record<string, string> {
  const light = tokensToCssProperties(theme?.tokens);
  if (mode !== 'dark') {
    return light;
  }
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(light)) {
    if (!COLOR.test(name)) {
      out[name] = value;
    }
  }
  for (const [name, value] of Object.entries(tokensToCssProperties(theme?.tokens_dark))) {
    if (COLOR.test(name)) {
      out[name] = value;
    }
  }
  return out;
}

export interface ApplyThemeOptions {
  /**
   * The color mode of the target. The default is the mode that `colorMode(target)` gives.
   * In the light mode, the tokens of `tokens` apply. In the dark mode, the color tokens of
   * `tokens_dark` apply. If the theme has no dark set, the dark colors of OathID apply.
   * The tokens that are not colors, for example the fonts and the radius, apply in the
   * two modes. Call `applyTheme` again when the mode changes.
   */
  mode?: ColorMode;
}

/* The properties that applyTheme set on each target. A new call removes the ones that it does not set again. */
const applied = new WeakMap<HTMLElement, Set<string>>();

/**
 * Apply the tokens of a theme as CSS custom properties for a color mode.
 * The default target is the document root. The function removes the color properties of
 * the theme that do not apply in the mode. It also removes the properties of an earlier
 * call on the same target that do not apply in this call, for example the tokens of an
 * earlier theme. Returns the names of the properties that it set.
 */
export function applyTheme(
  theme: ThemeInput | null | undefined,
  target: HTMLElement | undefined = globalThis.document?.documentElement,
  options: ApplyThemeOptions = {},
): string[] {
  if (!target) {
    return [];
  }
  const properties = themeToCssProperties(theme, options.mode ?? colorMode(target));
  const stale = new Set(applied.get(target));
  for (const name of Object.keys({ ...tokensToCssProperties(theme?.tokens), ...tokensToCssProperties(theme?.tokens_dark) })) {
    if (COLOR.test(name)) {
      stale.add(name);
    }
  }
  for (const name of stale) {
    if (!(name in properties)) {
      target.style.removeProperty(name);
    }
  }
  for (const [name, value] of Object.entries(properties)) {
    target.style.setProperty(name, value);
  }
  applied.set(target, new Set(Object.keys(properties)));
  return Object.keys(properties);
}

/**
 * Return the color mode of an element: the attribute data-oathid-theme of the element or of
 * a parent, else the color scheme of the system.
 */
export function colorMode(element?: Element | null): ColorMode {
  const chosen = element?.closest('[data-oathid-theme]')?.getAttribute('data-oathid-theme');
  if (chosen === 'light' || chosen === 'dark') {
    return chosen;
  }
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
