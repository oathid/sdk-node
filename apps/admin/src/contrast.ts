// The contrast errors of a theme (record 0023). The Admin API refuses a theme whose color
// pairs do not have the contrast of WCAG 2.2 level AA. Each field error of the problem
// gives the pair, the color scheme, the ratio and the necessary ratio.
import type { ProblemFieldError } from './api/types';
import { locale as uiLocale, t } from './i18n';

/** A color pair of a theme with too little contrast (field error code `contrast_too_low`). */
export interface ContrastError {
  pointer: string;
  scheme: 'light' | 'dark' | undefined;
  foreground: string;
  background: string;
  ratio: number;
  required: number | undefined;
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/* The scheme of the error, else the scheme of the pointer: /tokens_dark is dark, /tokens is light. */
function schemeOf(error: ProblemFieldError): ContrastError['scheme'] {
  if (error.scheme === 'light' || error.scheme === 'dark') return error.scheme;
  if (/^\/tokens_dark(\/|$)/.test(error.pointer)) return 'dark';
  if (/^\/tokens(\/|$)/.test(error.pointer)) return 'light';
  return undefined;
}

/** The field error code of a color pair with too little contrast. */
export const CONTRAST_TOO_LOW = 'contrast_too_low';

/**
 * Return the contrast error of a field error. Return undefined if the code is not
 * `contrast_too_low`, or if the field error has no pair of two token names and no ratio.
 */
export function contrastError(error: ProblemFieldError): ContrastError | undefined {
  const [foreground, background] = Array.isArray(error.pair) ? error.pair : [];
  if (
    error.code !== CONTRAST_TOO_LOW ||
    error.pair?.length !== 2 ||
    typeof foreground !== 'string' ||
    typeof background !== 'string' ||
    !finite(error.ratio)
  ) {
    return undefined;
  }
  return {
    pointer: error.pointer,
    scheme: schemeOf(error),
    foreground,
    background,
    ratio: error.ratio,
    required: finite(error.required) ? error.required : undefined,
  };
}

/** Return the contrast errors of the field errors of a problem, in their sequence. */
export function contrastErrors(errors: readonly ProblemFieldError[]): ContrastError[] {
  return errors.map(contrastError).filter((e): e is ContrastError => e !== undefined);
}

const formats = new Map<string, Intl.NumberFormat>();

/**
 * Show a contrast ratio in a locale, with two decimals or less, for example "4.5" or "3.27"
 * in English. The function removes the decimals after the second and does not round up.
 * Thus a ratio that is too low never shows the necessary ratio.
 */
export function formatRatio(value: number, locale: string = uiLocale): string {
  let format = formats.get(locale);
  if (!format) {
    const options: Intl.NumberFormatOptions = { maximumFractionDigits: 2, roundingMode: 'trunc' };
    try {
      format = new Intl.NumberFormat(locale, options);
    } catch {
      format = new Intl.NumberFormat('en', options);
    }
    formats.set(locale, format);
  }
  // Some engines do not know roundingMode. Remove the decimals here too. The small addition
  // keeps values such as 1.15, which is 114.99999999999999 after the multiplication.
  return format.format(Math.floor(value * 100 + 1e-6) / 100);
}

/**
 * Make the text of a contrast error, for example "Dark colors: color-muted on color-surface
 * has a contrast of 3.2:1. The minimum is 4.5:1." in English.
 */
export function contrastErrorText(error: ContrastError, locale: string = uiLocale): string {
  const scheme =
    error.scheme === 'dark'
      ? t('form.contrast.dark')
      : error.scheme === 'light'
        ? t('form.contrast.light')
        : t('form.contrast.anyScheme');
  const values = {
    scheme,
    foreground: error.foreground,
    background: error.background,
    ratio: formatRatio(error.ratio, locale),
  };
  return error.required === undefined
    ? t('form.contrast.itemNoMinimum', values)
    : t('form.contrast.item', { ...values, required: formatRatio(error.required, locale) });
}

// The contrast check of the theme preview (oathid/sdk-node#14). The Admin API is the authority:
// it refuses a theme with too little contrast, and the form shows its field errors (above).
// The preview uses the same pairs and the same ratios only to show a color pair with too
// little contrast before the save.

/** A color pair of the first-party UIs: a foreground token on a background token. */
export interface ThemePair {
  foreground: string;
  background: string;
  /** The necessary contrast ratio: 4.5 for text, 3 for other parts (WCAG 2.2 level AA). */
  required: number;
}

/** The color pairs of the first-party UIs. The list agrees with the pairs of the Admin API. */
export const THEME_PAIRS: readonly ThemePair[] = [
  { foreground: 'color-text', background: 'color-background', required: 4.5 },
  { foreground: 'color-text', background: 'color-surface', required: 4.5 },
  { foreground: 'color-muted', background: 'color-background', required: 4.5 },
  { foreground: 'color-muted', background: 'color-surface', required: 4.5 },
  { foreground: 'color-primary', background: 'color-surface', required: 4.5 },
  { foreground: 'color-primary', background: 'color-background', required: 4.5 },
  { foreground: 'color-primary-contrast', background: 'color-primary', required: 4.5 },
  { foreground: 'color-error', background: 'color-surface', required: 4.5 },
  { foreground: 'color-error', background: 'color-error-surface', required: 4.5 },
  { foreground: 'color-success', background: 'color-success-surface', required: 4.5 },
  { foreground: 'color-border', background: 'color-surface', required: 3 },
  { foreground: 'color-focus', background: 'color-surface', required: 3 },
  { foreground: 'color-focus', background: 'color-background', required: 3 },
];

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Tell if a value is a color in the form #rgb or #rrggbb: the form that the Admin API accepts. */
export function isHexColor(value: string): boolean {
  return HEX.test(value);
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** The relative luminance of a color in the form #rgb or #rrggbb (WCAG 2.2). */
function luminance(hex: string): number {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => channel(Number.parseInt(h.slice(i, i + 2), 16)));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** The contrast ratio of two colors in the form #rgb or #rrggbb, from 1 to 21 (WCAG 2.2). */
export function contrastRatio(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
}

/**
 * Return the pairs of a set of colors with too little contrast, as contrast errors. A pair
 * with a value that is not a color is not examined: the form shows that field error.
 */
export function lowContrastPairs(colors: Readonly<Record<string, string>>, scheme: 'light' | 'dark'): ContrastError[] {
  const out: ContrastError[] = [];
  for (const pair of THEME_PAIRS) {
    const fg = colors[pair.foreground];
    const bg = colors[pair.background];
    if (!fg || !bg || !isHexColor(fg) || !isHexColor(bg)) continue;
    const ratio = contrastRatio(fg, bg);
    if (ratio < pair.required) {
      out.push({ pointer: '', scheme, foreground: pair.foreground, background: pair.background, ratio, required: pair.required });
    }
  }
  return out;
}
