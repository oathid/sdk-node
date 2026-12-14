// The values of the theme form, and the conversion to the requests of the Admin API
// (oathid/sdk-node#14). The form has one field for each color token of the first-party UIs,
// in the light set (tokens) and in the dark set (tokens_dark). The other tokens, the
// languages and the text overrides are text fields.
import { DARK_TOKENS, DEFAULT_TOKENS } from '@oathid/theme';
import { mergePatchOf } from './api/merge-patch';
import type { Theme, ThemePatch, ThemeWrite } from './api/types';
import { isHexColor } from './contrast';
import { t } from './i18n';

/** The color tokens of the first-party UIs, in the sequence of @oathid/theme. */
export const COLOR_TOKENS = Object.keys(DEFAULT_TOKENS).filter((name) => name.startsWith('color-'));

export type ColorScheme = 'light' | 'dark';

/** The field id of a color token, for example "light-color-primary". */
export function colorField(scheme: ColorScheme, token: string): string {
  return `${scheme}-${token}`;
}

/** The form values. Each value is the text of one field, by field id. */
export interface ThemeValues {
  name: string;
  client_id: string;
  logo_url: string;
  languages: string;
  /** The tokens that are not color tokens of the form, one "name: value" on each line. */
  other_tokens: string;
  /** The text overrides as JSON. */
  texts: string;
  /** The color fields, by field id (colorField), for example "light-color-primary". */
  [colorField: string]: string;
}

const COLOR_FIELDS = (['light', 'dark'] as const).flatMap((scheme) => COLOR_TOKENS.map((token) => colorField(scheme, token)));

export type ThemeFieldErrors = Partial<Record<string, string>>;

/** The field ids in the sequence of the form. The focus goes to the first field with an error. */
export const THEME_FIELDS: readonly string[] = [
  'name',
  'client_id',
  ...COLOR_TOKENS.map((token) => colorField('light', token)),
  ...COLOR_TOKENS.map((token) => colorField('dark', token)),
  'other_tokens',
  'logo_url',
  'languages',
  'texts',
];

/** Map the JSON Pointers of the Admin API (without the first slash) to the field ids. */
export const THEME_POINTERS: Record<string, string> = {
  name: 'name',
  client_id: 'client_id',
  logo_url: 'logo_url',
  languages: 'languages',
  texts: 'texts',
  tokens: 'other_tokens',
  ...Object.fromEntries(COLOR_TOKENS.map((token) => [`tokens/${token}`, colorField('light', token)])),
  ...Object.fromEntries(COLOR_TOKENS.map((token) => [`tokens_dark/${token}`, colorField('dark', token)])),
};

export const EMPTY_THEME_VALUES: ThemeValues = {
  name: '',
  client_id: '',
  logo_url: '',
  languages: '',
  other_tokens: '',
  texts: '',
  ...Object.fromEntries(COLOR_FIELDS.map((field) => [field, ''])),
};

/** Make the form values of a theme. */
export function themeToValues(theme: Theme): ThemeValues {
  const tokens = theme.tokens ?? {};
  const dark = theme.tokens_dark ?? {};
  const colors: Record<string, string> = {};
  for (const token of COLOR_TOKENS) {
    colors[colorField('light', token)] = typeof tokens[token] === 'string' ? tokens[token] : '';
    colors[colorField('dark', token)] = typeof dark[token] === 'string' ? dark[token] : '';
  }
  const other = Object.entries(tokens)
    .filter(([name]) => !COLOR_TOKENS.includes(name))
    .map(([name, value]) => `${name}: ${value}`)
    .join('\n');
  const texts = theme.texts && Object.keys(theme.texts).length > 0 ? JSON.stringify(theme.texts, null, 2) : '';
  return {
    name: theme.name ?? '',
    client_id: theme.client_id ?? '',
    logo_url: theme.logo_url ?? '',
    languages: (theme.languages ?? []).join(', '),
    other_tokens: other,
    texts,
    ...colors,
  };
}

function lines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Read the other tokens: one "name: value" on each line. Return null for a line with an error. */
function parseOtherTokens(text: string): { tokens: Record<string, string>; error?: string } {
  const tokens: Record<string, string> = {};
  for (const line of lines(text)) {
    const colon = line.indexOf(':');
    const name = colon > 0 ? line.slice(0, colon).trim() : '';
    const value = colon > 0 ? line.slice(colon + 1).trim() : '';
    if (!name || !value || /\s/.test(name)) return { tokens, error: t('themeForm.error.tokenLine', { line }) };
    if (COLOR_TOKENS.includes(name)) return { tokens, error: t('themeForm.error.tokenIsColor', { name }) };
    if (Object.hasOwn(tokens, name)) return { tokens, error: t('themeForm.error.tokenTwice', { name }) };
    tokens[name] = value;
  }
  return { tokens };
}

/** Read the languages: language tags, separated by commas or spaces. */
export function parseLanguages(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function validLanguage(tag: string): boolean {
  try {
    return Intl.getCanonicalLocales(tag).length === 1;
  } catch {
    return false;
  }
}

/** Read the text overrides: a JSON object of languages, each an object of message keys and texts. */
function parseTexts(text: string): { texts: Record<string, Record<string, string>>; error?: string } {
  if (!text.trim()) return { texts: {} };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { texts: {}, error: t('themeForm.error.textsJson') };
  }
  const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!isObject(value)) return { texts: {}, error: t('themeForm.error.textsShape') };
  for (const keys of Object.values(value)) {
    if (!isObject(keys) || !Object.values(keys).every((v) => typeof v === 'string')) {
      return { texts: {}, error: t('themeForm.error.textsShape') };
    }
  }
  return { texts: value as Record<string, Record<string, string>> };
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !value.includes('#');
  } catch {
    return false;
  }
}

/** Validate the values before a request. The Admin API does the contrast check. */
export function validateTheme(values: ThemeValues): ThemeFieldErrors {
  const errors: ThemeFieldErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = t('themeForm.error.nameMissing');
  else if (name.length > 200) errors.name = t('field.error.tooLong');
  for (const field of COLOR_FIELDS) {
    const value = values[field]?.trim();
    if (value && !isHexColor(value)) errors[field] = t('themeForm.error.color');
  }
  const other = parseOtherTokens(values.other_tokens);
  if (other.error) errors.other_tokens = other.error;
  const logo = values.logo_url.trim();
  if (logo && !isHttpUrl(logo)) errors.logo_url = t('themeForm.error.url');
  const badLanguage = parseLanguages(values.languages).find((tag) => !validLanguage(tag));
  if (badLanguage) errors.languages = t('themeForm.error.language', { tag: badLanguage });
  const texts = parseTexts(values.texts);
  if (texts.error) errors.texts = texts.error;
  return errors;
}

/** The colors of one set of the form, by token name. Empty fields are not in the result. */
export function formColors(values: ThemeValues, scheme: ColorScheme): Record<string, string> {
  const out: Record<string, string> = {};
  for (const token of COLOR_TOKENS) {
    const value = values[colorField(scheme, token)]?.trim();
    if (value) out[token] = value;
  }
  return out;
}

/**
 * The colors that the UIs show for one set: the built-in values of @oathid/theme, and the
 * colors of the form that are correct.
 */
export function effectiveColors(values: ThemeValues, scheme: ColorScheme): Record<string, string> {
  const builtIn = scheme === 'dark' ? DARK_TOKENS : DEFAULT_TOKENS;
  const out: Record<string, string> = {};
  for (const token of COLOR_TOKENS) out[token] = builtIn[token]!;
  for (const [token, value] of Object.entries(formColors(values, scheme))) {
    if (isHexColor(value)) out[token] = value;
  }
  return out;
}

/**
 * Make the theme document of the form values. `base` is the theme that the form edits: its
 * tokens_dark members that the form does not show stay.
 */
export function valuesToWrite(values: ThemeValues, base?: Theme): ThemeWrite {
  const tokens = { ...parseOtherTokens(values.other_tokens).tokens, ...formColors(values, 'light') };
  const keep = Object.fromEntries(Object.entries(base?.tokens_dark ?? {}).filter(([name]) => !COLOR_TOKENS.includes(name)));
  const dark = { ...keep, ...formColors(values, 'dark') };
  return {
    name: values.name.trim(),
    client_id: values.client_id.trim() || null,
    tokens,
    tokens_dark: Object.keys(dark).length > 0 ? dark : null,
    logo_url: values.logo_url.trim() || null,
    languages: parseLanguages(values.languages),
    texts: parseTexts(values.texts).texts,
  };
}

/** The create request: the members without a value are not sent. */
export function themeCreateRequest(values: ThemeValues): ThemeWrite {
  const write = valuesToWrite(values);
  const body: ThemeWrite = { name: write.name ?? '', tokens: write.tokens ?? {} };
  if (write.client_id) body.client_id = write.client_id;
  if (write.tokens_dark) body.tokens_dark = write.tokens_dark;
  if (write.logo_url) body.logo_url = write.logo_url;
  if (write.languages?.length) body.languages = write.languages;
  if (write.texts && Object.keys(write.texts).length > 0) body.texts = write.texts;
  return body;
}

/** The members of a theme that the form edits, as the Admin API stores them. */
function editableOf(theme: Theme): ThemeWrite {
  const dark = theme.tokens_dark && Object.keys(theme.tokens_dark).length > 0 ? theme.tokens_dark : null;
  return {
    name: theme.name ?? '',
    client_id: theme.client_id ?? null,
    tokens: theme.tokens ?? {},
    tokens_dark: dark,
    logo_url: theme.logo_url ?? null,
    languages: theme.languages ?? [],
    texts: theme.texts ?? {},
  };
}

/**
 * The update request: a JSON Merge Patch with the changes of the form. A token or a text
 * that the form removed is null. The legal links are not in the form, thus they stay.
 */
export function themePatch(base: Theme, values: ThemeValues): ThemePatch {
  return mergePatchOf(editableOf(base), valuesToWrite(values, base)) as ThemePatch;
}

/** Tell if a theme has a set of dark colors. */
export function hasDarkColors(theme: Theme): boolean {
  return !!theme.tokens_dark && Object.keys(theme.tokens_dark).length > 0;
}
