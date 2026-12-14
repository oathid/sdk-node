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
