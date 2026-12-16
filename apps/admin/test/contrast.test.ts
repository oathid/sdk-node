import { describe, expect, it } from 'vitest';
import type { ProblemFieldError } from '../src/api/types';
import { mapProblem } from '../src/components/problem';
import { contrastError, contrastErrors, contrastErrorText, formatRatio } from '../src/contrast';

/* A field error of a refused theme, as the Admin API sends it (admin.yaml, Problem.errors). */
const darkMuted: ProblemFieldError = {
  pointer: '/tokens_dark/color-muted',
  code: 'contrast_too_low',
  detail: 'the contrast of color-muted on color-surface is 3.20:1, and it must be 4.5:1 or more',
  scheme: 'dark',
  pair: ['color-muted', 'color-surface'],
  ratio: 3.2,
  required: 4.5,
};

const lightBorder: ProblemFieldError = {
  pointer: '/tokens/color-border',
  code: 'contrast_too_low',
  scheme: 'light',
  pair: ['color-border', 'color-surface'],
  ratio: 2.41,
  required: 3,
};

const colorFormat: ProblemFieldError = {
  pointer: '/tokens/color-text',
  code: 'color_format',
  detail: 'the value must be a color in the form #rgb or #rrggbb',
};

describe('formatRatio', () => {
  it('shows two decimals or less in the locale', () => {
    expect(formatRatio(3.2, 'en')).toBe('3.2');
    expect(formatRatio(4.5, 'en')).toBe('4.5');
    expect(formatRatio(3, 'en')).toBe('3');
    expect(formatRatio(3.27, 'en')).toBe('3.27');
    expect(formatRatio(21, 'en')).toBe('21');
    expect(formatRatio(3.2, 'de')).toBe('3,2');
  });

  it('removes the decimals after the second, thus a ratio that is too low never shows the minimum', () => {
    expect(formatRatio(4.499, 'en')).toBe('4.49');
    expect(formatRatio(2.999, 'en')).toBe('2.99');
  });

  it('keeps a value with two decimals that the multiplication by 100 makes smaller', () => {
    expect(formatRatio(1.15, 'en')).toBe('1.15');
    expect(formatRatio(4.35, 'en')).toBe('4.35');
  });

  it('uses English for a locale that is not correct', () => {
    expect(formatRatio(3.2, 'not a locale!')).toBe('3.2');
  });
});

describe('contrastError', () => {
  it('reads the pair, the scheme, the ratio and the minimum', () => {
    expect(contrastError(darkMuted)).toEqual({
      pointer: '/tokens_dark/color-muted',
      scheme: 'dark',
      foreground: 'color-muted',
      background: 'color-surface',
      ratio: 3.2,
      required: 4.5,
    });
  });

  it('finds the scheme in the pointer if the error has no scheme', () => {
    expect(contrastError({ ...darkMuted, scheme: undefined })?.scheme).toBe('dark');
    expect(contrastError({ ...lightBorder, scheme: undefined })?.scheme).toBe('light');
    expect(contrastError({ ...lightBorder, scheme: undefined, pointer: '/name' })?.scheme).toBeUndefined();
  });

  it('ignores a field error without a pair of two token names and a ratio', () => {
    expect(contrastError(colorFormat)).toBeUndefined();
    expect(contrastError({ ...darkMuted, code: 'size_too_low' })).toBeUndefined();
    expect(contrastError({ ...darkMuted, pair: ['color-muted'] })).toBeUndefined();
    expect(contrastError({ ...darkMuted, pair: ['color-muted', 7] as unknown as string[] })).toBeUndefined();
    expect(contrastError({ ...darkMuted, ratio: undefined })).toBeUndefined();
    expect(contrastError({ ...darkMuted, ratio: Number.NaN })).toBeUndefined();
  });

  it('keeps the sequence of the problem', () => {
    expect(contrastErrors([darkMuted, colorFormat, lightBorder]).map((e) => e.foreground)).toEqual(['color-muted', 'color-border']);
  });
});

describe('contrastErrorText', () => {
  it('gives the scheme, the two token names, the ratio and the minimum', () => {
    expect(contrastErrorText(contrastError(darkMuted)!, 'en')).toBe(
      'Dark colors: color-muted on color-surface has a contrast of 3.2:1. The minimum is 4.5:1.',
    );
    expect(contrastErrorText(contrastError(lightBorder)!, 'en')).toBe(
      'Light colors: color-border on color-surface has a contrast of 2.41:1. The minimum is 3:1.',
    );
  });

  it('formats the numbers in the locale', () => {
    expect(contrastErrorText(contrastError(darkMuted)!, 'de')).toBe(
      'Dark colors: color-muted on color-surface has a contrast of 3,2:1. The minimum is 4,5:1.',
    );
  });

  it('has a text without a scheme and without a minimum', () => {
    expect(contrastErrorText(contrastError({ ...darkMuted, pointer: '/x', scheme: undefined, required: undefined })!, 'en')).toBe(
      'Colors: color-muted on color-surface has a contrast of 3.2:1.',
    );
  });
});

describe('mapProblem', () => {
  it('gives a contrast error to its field, and the first field error of a field wins', () => {
    const mapped = mapProblem(
      { code: 'validation_failed', fieldErrors: [darkMuted, { ...darkMuted, pair: ['color-text', 'color-surface'] }, lightBorder] },
      { tokens_dark: 'tokensDark', tokens: 'tokens' },
    );
    expect(mapped.fields).toEqual({
      tokensDark: 'Dark colors: color-muted on color-surface has a contrast of 3.2:1. The minimum is 4.5:1.',
      tokens: 'Light colors: color-border on color-surface has a contrast of 2.41:1. The minimum is 3:1.',
    });
    expect(mapped.unmatched).toEqual([]);
  });

  it('does not put a contrast error without a field in the unmatched list', () => {
    const mapped = mapProblem({ code: 'validation_failed', fieldErrors: [darkMuted, colorFormat] }, { name: 'name' });
    expect(mapped.fields).toEqual({});
    expect(mapped.unmatched).toEqual([
      '/tokens/color-text: the value must be a color in the form #rgb or #rrggbb (color_format)',
    ]);
  });

  it('maps a problem code without pointers to a field', () => {
    const mapped = mapProblem({ code: 'identifier_taken', fieldErrors: [] }, {}, { identifier_taken: { field: 'email', text: 'Taken.' } });
    expect(mapped.fields).toEqual({ email: 'Taken.' });
  });

  it('gives the text of a field error code for its field, else the general text of the code', () => {
    const errors = [
      { pointer: '/tenant_ids', code: 'required', detail: 'give at least one tenant' },
      { pointer: '/name', code: 'required' },
      { pointer: '/tenant_ids/0', code: 'not_found', detail: 'the tenant does not exist' },
    ];
    const texts = { tenants: { required: 'Select a tenant.' } };
    expect(mapProblem({ code: 'validation_failed', fieldErrors: errors }, { tenant_ids: 'tenants', name: 'name' }, undefined, texts).fields).toEqual({
      tenants: 'Select a tenant.',
      name: 'Type a value.',
    });
    expect(mapProblem({ code: 'validation_failed', fieldErrors: errors.slice(2) }, { tenant_ids: 'tenants' }, undefined, texts).fields).toEqual({
      tenants: 'the tenant does not exist (not_found)',
    });
    const inherited = [{ pointer: '/tenant_ids', code: 'toString', detail: 'a code with the name of a member of Object' }];
    expect(mapProblem({ code: 'validation_failed', fieldErrors: inherited }, { tenant_ids: 'tenants' }, undefined, texts).fields).toEqual({
      tenants: 'a code with the name of a member of Object (toString)',
    });
  });
});
