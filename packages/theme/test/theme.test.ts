import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DARK_TOKENS, DEFAULT_TOKENS, applyTheme, colorMode, defaultTokensCss, themeToCssProperties } from '../src/index';
import type { ThemeDocument } from '../src/index';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('applyTheme', () => {
  it('sets the tokens of a theme document on the document root by default', () => {
    const theme: ThemeDocument = { id: 'default', tokens: { 'color-primary': '#0b5fff', radius: '8px' } };
    expect(applyTheme(theme)).toEqual(['--oathid-color-primary', '--oathid-radius']);
    expect(document.documentElement.style.getPropertyValue('--oathid-color-primary')).toBe('#0b5fff');
    expect(document.documentElement.style.getPropertyValue('--oathid-radius')).toBe('8px');
  });

  it('sets the tokens on a given element', () => {
    const el = document.createElement('div');
    applyTheme({ tokens: { 'color-text': '#000000' } }, el);
    expect(el.style.getPropertyValue('--oathid-color-text')).toBe('#000000');
  });

  it('applies only the tokens that are not colors in the dark mode without a dark set, and removes the color tokens', () => {
    const el = document.createElement('div');
    const theme = { tokens: { 'color-text': '#111827', 'color-primary': '#0b5fff', radius: '8px' } };
    applyTheme(theme, el, { mode: 'light' });
    expect(el.style.getPropertyValue('--oathid-color-text')).toBe('#111827');
    expect(applyTheme(theme, el, { mode: 'dark' })).toEqual(['--oathid-radius']);
    expect(el.style.getPropertyValue('--oathid-color-text')).toBe('');
    expect(el.style.getPropertyValue('--oathid-radius')).toBe('8px');
  });

  describe('with a dark set (tokens_dark)', () => {
    const theme: ThemeDocument = {
      id: 'thm_acme',
      tokens: { 'color-primary': '#0b5fff', 'color-text': '#111827', 'color-muted': '#4b5563', radius: '8px' },
      tokens_dark: { 'color-primary': '#8ab4ff', 'color-text': '#f5f5f5', 'color-surface': '#1a1a2e' },
    };

    it('applies the light colors and the other tokens in the light mode', () => {
      const el = document.createElement('div');
      expect(applyTheme(theme, el, { mode: 'light' })).toEqual([
        '--oathid-color-primary',
        '--oathid-color-text',
        '--oathid-color-muted',
        '--oathid-radius',
      ]);
      expect(el.style.getPropertyValue('--oathid-color-primary')).toBe('#0b5fff');
      expect(el.style.getPropertyValue('--oathid-color-text')).toBe('#111827');
      expect(el.style.getPropertyValue('--oathid-radius')).toBe('8px');
      expect(el.style.getPropertyValue('--oathid-color-surface')).toBe('');
    });

    it('applies the dark colors and the other tokens in the dark mode', () => {
      const el = document.createElement('div');
      expect(applyTheme(theme, el, { mode: 'dark' })).toEqual([
        '--oathid-radius',
        '--oathid-color-primary',
        '--oathid-color-text',
        '--oathid-color-surface',
      ]);
      expect(el.style.getPropertyValue('--oathid-color-primary')).toBe('#8ab4ff');
      expect(el.style.getPropertyValue('--oathid-color-text')).toBe('#f5f5f5');
      expect(el.style.getPropertyValue('--oathid-color-surface')).toBe('#1a1a2e');
      expect(el.style.getPropertyValue('--oathid-radius')).toBe('8px');
      /* A light color without a dark value does not apply: the dark value of OathID applies. */
      expect(el.style.getPropertyValue('--oathid-color-muted')).toBe('');
    });

    it('changes the colors when the mode changes, and removes the colors of the other mode', () => {
      const el = document.createElement('div');
      applyTheme(theme, el, { mode: 'light' });
      applyTheme(theme, el, { mode: 'dark' });
      expect(el.style.getPropertyValue('--oathid-color-primary')).toBe('#8ab4ff');
      expect(el.style.getPropertyValue('--oathid-color-muted')).toBe('');
      applyTheme(theme, el, { mode: 'light' });
      expect(el.style.getPropertyValue('--oathid-color-primary')).toBe('#0b5fff');
      expect(el.style.getPropertyValue('--oathid-color-muted')).toBe('#4b5563');
      expect(el.style.getPropertyValue('--oathid-color-surface')).toBe('');
      expect(el.style.getPropertyValue('--oathid-radius')).toBe('8px');
    });

    it('uses the mode of the target if no mode is given', () => {
      const outer = document.createElement('div');
      outer.setAttribute('data-oathid-theme', 'dark');
      const el = document.createElement('div');
      outer.append(el);
      applyTheme(theme, el);
      expect(el.style.getPropertyValue('--oathid-color-text')).toBe('#f5f5f5');
      outer.setAttribute('data-oathid-theme', 'light');
      applyTheme(theme, el);
      expect(el.style.getPropertyValue('--oathid-color-text')).toBe('#111827');
    });

    it('ignores the tokens of the dark set that are not colors', () => {
      expect(themeToCssProperties({ tokens: { radius: '8px' }, tokens_dark: { radius: '2px', 'color-text': '#ffffff' } }, 'dark')).toEqual({
        '--oathid-radius': '8px',
        '--oathid-color-text': '#ffffff',
      });
    });
  });

  it('removes the properties of an earlier theme that the new theme does not have', () => {
    const el = document.createElement('div');
    applyTheme({ tokens: { radius: '8px' }, tokens_dark: { 'color-surface': '#1a1a2e' } }, el, { mode: 'dark' });
    expect(el.style.getPropertyValue('--oathid-color-surface')).toBe('#1a1a2e');
    expect(applyTheme({ tokens: { 'font-size': '1.125rem' } }, el, { mode: 'dark' })).toEqual(['--oathid-font-size']);
    expect(el.style.getPropertyValue('--oathid-color-surface')).toBe('');
    expect(el.style.getPropertyValue('--oathid-radius')).toBe('');
    expect(el.style.getPropertyValue('--oathid-font-size')).toBe('1.125rem');
  });

  it('keeps the properties that a page set itself', () => {
    const el = document.createElement('div');
    el.style.setProperty('--oathid-color-text', '#222222');
    applyTheme({ tokens: { radius: '8px' } }, el, { mode: 'dark' });
    expect(el.style.getPropertyValue('--oathid-color-text')).toBe('#222222');
  });

  it.each([
    ['no dark set', undefined],
    ['a dark set of null', null],
    ['an empty dark set', {}],
  ])('applies the dark colors of OathID in the dark mode for a theme with %s', (_name, dark) => {
    const el = document.createElement('div');
    const theme = { tokens: { 'color-text': '#111827', radius: '8px' }, tokens_dark: dark };
    applyTheme(theme, el, { mode: 'light' });
    expect(applyTheme(theme, el, { mode: 'dark' })).toEqual(['--oathid-radius']);
    expect(el.style.getPropertyValue('--oathid-color-text')).toBe('');
  });

  it('reads the color mode from data-oathid-theme', () => {
    const outer = document.createElement('div');
    outer.setAttribute('data-oathid-theme', 'dark');
    const inner = document.createElement('span');
    outer.append(inner);
    expect(colorMode(inner)).toBe('dark');
    outer.setAttribute('data-oathid-theme', 'light');
    expect(colorMode(inner)).toBe('light');
  });

  it('does nothing without a theme', () => {
    expect(applyTheme(null, document.createElement('div'))).toEqual([]);
  });

  it('accepts nested tokens and the Design Tokens format', () => {
    expect(
      themeToCssProperties({ tokens: { color: { surface: '#fff', primaryContrast: { value: '#000' } }, radius: 4 } }),
    ).toEqual({ '--oathid-color-surface': '#fff', '--oathid-color-primary-contrast': '#000', '--oathid-radius': '4' });
  });

  it('refuses values that can start a new declaration or load a resource, and names that are not correct', () => {
    expect(
      themeToCssProperties({
        tokens: { a: 'red; background: blue', b: 'url(https://x.example/a.png)', c: '}', d: ['x'], e: null, f: '', 'bad name!': '#000' },
      }),
    ).toEqual({});
  });
});

describe('the JSON Schema of the theme document', () => {
  const schema = JSON.parse(read('../src/generated/theme-document.schema.json')) as {
    $schema: string;
    required: string[];
    properties: Record<string, { type?: unknown; additionalProperties?: { type?: string } }>;
  };

  it('is a JSON Schema 2020-12 document with the members of flow.yaml', () => {
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.required).toEqual(['id', 'tokens']);
    expect(Object.keys(schema.properties)).toEqual(['id', 'name', 'tokens', 'tokens_dark', 'logo_url', 'legal_links', 'languages', 'texts']);
    expect(schema.properties.tokens?.additionalProperties).toEqual({ type: 'string' });
    expect(schema.properties.tokens_dark?.additionalProperties).toEqual({ type: 'string' });
  });

  it('has no OpenAPI keywords that JSON Schema does not know', () => {
    expect(JSON.stringify(schema)).not.toContain('"example"');
  });
});

describe('the tokens', () => {
  it('agree with tokens.css', () => {
    const css = read('../src/css/tokens.css');
    for (const [name, value] of Object.entries(DEFAULT_TOKENS)) {
      expect(css).toContain(`--oathid-${name}: ${value};`);
    }
    for (const [name, value] of Object.entries(DARK_TOKENS)) {
      expect(css).toContain(`--oathid-${name}: ${value};`);
    }
    expect(css).toContain('@media (prefers-color-scheme: dark)');
  });

  it('give the CSS text of the defaults', () => {
    expect(defaultTokensCss()).toContain('--oathid-color-primary: #1d4ed8;');
  });
});

/* WCAG 2.2 contrast ratio of two sRGB colors in the form #rrggbb. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/* Text pairs need 4.5:1 (WCAG 1.4.3). Pairs of controls and focus rings need 3:1 (WCAG 1.4.11). */
const TEXT_PAIRS: Array<[string, string]> = [
  ['color-text', 'color-background'],
  ['color-text', 'color-surface'],
  ['color-muted', 'color-background'],
  ['color-muted', 'color-surface'],
  ['color-primary', 'color-surface'],
  ['color-primary', 'color-background'],
  ['color-primary-contrast', 'color-primary'],
  ['color-error', 'color-surface'],
  ['color-error', 'color-error-surface'],
  ['color-success', 'color-success-surface'],
];
const NON_TEXT_PAIRS: Array<[string, string]> = [
  ['color-border', 'color-surface'],
  ['color-focus', 'color-surface'],
  ['color-focus', 'color-background'],
];

describe.each([
  ['light', DEFAULT_TOKENS],
  ['dark', { ...DEFAULT_TOKENS, ...DARK_TOKENS }],
] as const)('the %s colors', (_mode, tokens) => {
  it.each(TEXT_PAIRS)('%s on %s has a contrast of 4.5:1 or more', (fg, bg) => {
    expect(contrast(tokens[fg]!, tokens[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(NON_TEXT_PAIRS)('%s on %s has a contrast of 3:1 or more', (fg, bg) => {
    expect(contrast(tokens[fg]!, tokens[bg]!)).toBeGreaterThanOrEqual(3);
  });
});
