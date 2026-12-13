import { describe, expect, it } from 'vitest';
import { DEFAULT_TEXTS, createTranslator, interpolate } from '../src/i18n.js';
import { applyTheme, defaultTokensCss, themeToCssProperties } from '../src/theme.js';

describe('createTranslator', () => {
  it('uses the server text for English labels', () => {
    const t = createTranslator({ lang: 'en' });
    expect(t({ key: 'field.identifier', text: 'Email address' })).toBe('Email address');
  });

  it('uses the English default for a key without a text', () => {
    const t = createTranslator();
    expect(t('button.continue')).toBe(DEFAULT_TEXTS['button.continue']);
    expect(t('no.such.key')).toBe('no.such.key');
  });

  it('uses the translation file for other languages, then the server text', () => {
    const t = createTranslator({ lang: 'fr-CA', translations: { fr: { 'field.identifier': 'Adresse courriel' } } });
    expect(t({ key: 'field.identifier', text: 'Email address' })).toBe('Adresse courriel');
    expect(t({ key: 'field.code', text: 'Code' })).toBe('Code');
  });

  it('applies theme overrides first, also by language', () => {
    const t = createTranslator({
      lang: 'de',
      overrides: { 'title.sign_in': 'Welcome', de: { 'button.continue': 'Weiter' } },
    });
    expect(t('title.sign_in')).toBe('Welcome');
    expect(t('button.continue')).toBe('Weiter');
  });

  it('puts context values into placeholders', () => {
    const t = createTranslator();
    expect(t('error.rate_limited.seconds', { seconds: 30 })).toBe('Too many attempts. Wait 30 seconds, then try again.');
    expect(interpolate('A {x} and {y}', { x: 1 })).toBe('A 1 and {y}');
    expect(t({ key: 'k', text: 'Sent to {address}.', context: { address: 'a...@example.com' } })).toBe('Sent to a...@example.com.');
  });
});

describe('theme tokens', () => {
  it('converts flat and nested tokens to custom properties', () => {
    expect(
      themeToCssProperties({
        tokens: {
          'color.primary': '#1a56db',
          color: { surface: '#fff', primaryContrast: { value: '#000' } },
          radius: 4,
          font_family: 'Inter, sans-serif',
        },
      }),
    ).toEqual({
      '--oathid-color-primary': '#1a56db',
      '--oathid-color-surface': '#fff',
      '--oathid-color-primary-contrast': '#000',
      '--oathid-radius': '4',
      '--oathid-font-family': 'Inter, sans-serif',
    });
  });

  it('refuses values that can start a new declaration or load a resource', () => {
    expect(
      themeToCssProperties({
        tokens: { a: 'red; background: blue', b: 'url(https://x.example/a.png)', c: '}', d: ['x'], e: null, f: '' },
      }),
    ).toEqual({});
  });

  it('refuses token names that are not correct', () => {
    expect(themeToCssProperties({ tokens: { 'bad name!': '#000' } })).toEqual({});
  });

  it('applies the tokens to an element', () => {
    const el = document.createElement('div');
    expect(applyTheme({ tokens: { 'color.primary': '#123456' } }, el)).toEqual(['--oathid-color-primary']);
    expect(el.style.getPropertyValue('--oathid-color-primary')).toBe('#123456');
    expect(applyTheme(null, el)).toEqual([]);
  });

  it('gives the default tokens as CSS', () => {
    expect(defaultTokensCss()).toContain('--oathid-color-primary: #1d4ed8;');
  });
});
