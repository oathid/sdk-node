import { describe, expect, it } from 'vitest';
import { applyMergePatch, mergePatchOf } from '../src/api/merge-patch';
import type { Theme, Webhook } from '../src/api/types';
import { webhookPatch, webhookToValues } from '../src/components/WebhookFields';
import { flowDefinitionRequest, toValues as flowValues } from '../src/pages/FlowDefinitionPage';
import { riskPolicyRequest, toValues as riskValues } from '../src/pages/RiskPolicyPage';
import { contrastErrorText, contrastRatio, isHexColor, lowContrastPairs } from '../src/contrast';
import { FLOW_METHODS, methodList, moveMethod, toggleMethod } from '../src/flow-definitions';
import { parseHash, routeHref, type Route } from '../src/router';
import {
  COLOR_TOKENS,
  EMPTY_THEME_VALUES,
  effectiveColors,
  THEME_FIELDS,
  themeCreateRequest,
  themePatch,
  themeToValues,
  validateTheme,
  valuesToWrite,
} from '../src/theme-form';

const theme: Theme = {
  id: 'thm_1',
  name: 'Shop',
  client_id: 'cli_1',
  tokens: { 'color-primary': '#0f5c4d', radius: '10px' },
  tokens_dark: { 'color-surface': '#13221f', 'color-custom': '#123456' },
  logo_url: 'https://cdn.example.com/logo.svg',
  legal_links: [{ key: 'privacy', url: 'https://example.com/privacy' }],
  languages: ['en', 'fr'],
  texts: { en: { 'sign_in.title': 'Hi' }, fr: { 'sign_in.title': 'Salut' } },
  created_at: '2026-11-01T09:00:00Z',
  updated_at: '2026-11-01T09:00:00Z',
};

describe('mergePatchOf', () => {
  it('gives only the changes, null for a removed member, and a patch of each changed object', () => {
    const before = { a: 1, b: { x: '1', y: '2' }, c: ['p'], d: 'keep', e: { z: '1' } };
    const after = { a: 2, b: { x: '1', y: '3', w: '4' }, c: ['p', 'q'], d: 'keep', e: null };
    const patch = mergePatchOf(before, after);
    expect(patch).toEqual({ a: 2, b: { y: '3', w: '4' }, c: ['p', 'q'], e: null });
    expect(applyMergePatch(before, patch)).toEqual({ a: 2, b: { x: '1', y: '3', w: '4' }, c: ['p', 'q'], d: 'keep' });
  });

  it('gives an empty patch for the same document', () => {
    expect(mergePatchOf({ a: { b: ['c'] } }, { a: { b: ['c'] } })).toEqual({});
  });

  it('replaces an object that was null', () => {
    expect(mergePatchOf({ a: null }, { a: { b: '1' } })).toEqual({ a: { b: '1' } });
  });
});

describe('theme form', () => {
  it('has one field for each color token in each set', () => {
    expect(COLOR_TOKENS).toHaveLength(13);
    expect(THEME_FIELDS.filter((f) => f.startsWith('light-'))).toHaveLength(13);
    expect(THEME_FIELDS.filter((f) => f.startsWith('dark-'))).toHaveLength(13);
  });

  it('makes the values of a theme', () => {
    const values = themeToValues(theme);
    expect(values['light-color-primary']).toBe('#0f5c4d');
    expect(values['light-color-text']).toBe('');
    expect(values['dark-color-surface']).toBe('#13221f');
    expect(values.other_tokens).toBe('radius: 10px');
    expect(values.languages).toBe('en, fr');
    expect(JSON.parse(values.texts)).toEqual(theme.texts);
  });

  it('gives an empty patch when nothing changes, and keeps the dark tokens that the form does not show', () => {
    expect(themePatch(theme, themeToValues(theme))).toEqual({});
    expect(valuesToWrite(themeToValues(theme), theme).tokens_dark).toEqual({ 'color-surface': '#13221f', 'color-custom': '#123456' });
  });

  it('sends null for a removed token, text, logo and client', () => {
    const values = {
      ...themeToValues(theme),
      'light-color-primary': '',
      other_tokens: 'radius: 4px',
      client_id: ' ',
      logo_url: '',
      texts: '{"en": {"sign_in.title": "Hi"}}',
    };
    expect(themePatch(theme, values)).toEqual({
      client_id: null,
      tokens: { 'color-primary': null, radius: '4px' },
      logo_url: null,
      texts: { fr: null },
    });
  });

  it('removes the set of dark colors when each dark field is empty and no other dark token stays', () => {
    const base = { ...theme, tokens_dark: { 'color-surface': '#13221f' } };
    const values = { ...themeToValues(base), 'dark-color-surface': '' };
    expect(themePatch(base, values)).toEqual({ tokens_dark: null });
  });

  it('makes a create request without the empty members', () => {
    const values = { ...EMPTY_THEME_VALUES, name: ' New ', 'light-color-text': '#111' };
    expect(themeCreateRequest(values)).toEqual({ name: 'New', tokens: { 'color-text': '#111' } });
  });

  it('finds the values that the Admin API refuses', () => {
    const errors = validateTheme({
      ...EMPTY_THEME_VALUES,
      'dark-color-primary': 'blue',
      other_tokens: 'radius: 4px\ncolor-text: #fff',
      logo_url: 'javascript:alert(1)',
      languages: 'en fr 12',
      texts: '[1]',
    });
    expect(Object.keys(errors).sort()).toEqual(['dark-color-primary', 'languages', 'logo_url', 'name', 'other_tokens', 'texts']);
    expect(errors.other_tokens).toBe('Type color-text in the field of the light colors.');
    expect(errors.languages).toBe('This value is not a language tag: 12');
    expect(validateTheme({ ...EMPTY_THEME_VALUES, name: 'A', other_tokens: 'radius: 1px\nradius: 2px' }).other_tokens).toBe(
      'The token radius is on more than one line.',
    );
    expect(validateTheme(themeToValues(theme))).toEqual({});
  });

  it('gives the built-in colors for the empty fields and the incorrect values', () => {
    const values = { ...EMPTY_THEME_VALUES, 'dark-color-surface': '#000', 'dark-color-text': 'red' };
    const colors = effectiveColors(values, 'dark');
    expect(colors['color-surface']).toBe('#000');
    expect(colors['color-text']).toBe('#f9fafb');
  });
});

describe('preview contrast', () => {
  it('computes the WCAG ratio of #rgb and #rrggbb colors', () => {
    expect(contrastRatio('#000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#fff')).toBeCloseTo(4.48, 2);
    expect(isHexColor('#12')).toBe(false);
    expect(isHexColor('#AbCdEf')).toBe(true);
  });

  it('gives no pair for the built-in colors, and each pair with too little contrast for a light muted color', () => {
    expect(lowContrastPairs(effectiveColors(EMPTY_THEME_VALUES, 'light'), 'light')).toEqual([]);
    expect(lowContrastPairs(effectiveColors(EMPTY_THEME_VALUES, 'dark'), 'dark')).toEqual([]);
    const low = lowContrastPairs(effectiveColors({ ...EMPTY_THEME_VALUES, 'light-color-muted': '#999999' }, 'light'), 'light');
    expect(low.map((e) => contrastErrorText(e, 'en'))).toEqual([
      'Light colors: color-muted on color-background has a contrast of 2.58:1. The minimum is 4.5:1.',
      'Light colors: color-muted on color-surface has a contrast of 2.84:1. The minimum is 4.5:1.',
    ]);
  });
});

describe('flow definitions', () => {
  it('lists the selected methods first, then the other methods of the flow type', () => {
    expect(methodList('settings', ['totp', 'passkey'])).toEqual(['totp', 'passkey', 'security_key', 'recovery_code']);
    expect(FLOW_METHODS.verification).toEqual(['email_code']);
  });

  it('moves and toggles a method', () => {
    expect(moveMethod(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(moveMethod(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
    expect(toggleMethod(['a', 'b'], 'a', true)).toEqual(['a', 'b']);
    expect(toggleMethod(['a'], 'b', true)).toEqual(['a', 'b']);
    expect(toggleMethod(['a', 'b'], 'a', false)).toEqual(['b']);
  });
});

describe('webhook patch', () => {
  const hook: Webhook = {
    id: 'whk_1',
    url: 'https://a.example.com',
    event_types: ['oathid.identity.created'],
    enabled: true,
    created_at: '2026-11-01T09:00:00Z',
    updated_at: '2026-11-01T09:00:00Z',
  };

  it('sends only the changed members', () => {
    expect(webhookPatch(hook, webhookToValues(hook))).toEqual({});
    expect(webhookPatch(hook, { ...webhookToValues(hook), enabled: false, description: 'x' })).toEqual({ enabled: false, description: 'x' });
  });
});

describe('the PUT requests keep the members that the page does not show', () => {
  it('sends the risk policy with the unknown members and without updated_at', () => {
    const base = {
      ip_velocity: { window_seconds: 60, delay_threshold: 20, block_threshold: 60, burst: 3 },
      identifier_velocity: { window_seconds: 900, delay_threshold: 6, block_threshold: 12 },
      ip_identifiers: { window_seconds: 600, delay_threshold: 5, block_threshold: 10 },
      code_guessing: { max_failures: 5, lock_seconds: 900, free_codes: 3, max_code_wait_seconds: 7200 },
      delay_ms: 1500,
      ip_velocity_v6: { window_seconds: 60, delay_threshold: 10, block_threshold: 20 },
      updated_at: '2026-12-01T09:00:00Z',
    };
    const values = { ...riskValues(base), delay_ms: '2000', 'code_guessing-free_codes': '' };
    const body = riskPolicyRequest(values, base);
    expect(body).not.toHaveProperty('updated_at');
    expect(body).toMatchObject({ delay_ms: 2000, ip_velocity_v6: base.ip_velocity_v6, ip_velocity: { burst: 3 } });
    expect(body.code_guessing).toEqual({ max_failures: 5, lock_seconds: 900, max_code_wait_seconds: 7200 });
  });

  it('sends the flow definition with the unknown members, and registration_enabled only when the read has it', () => {
    const base = {
      type: 'recovery' as const,
      enabled: true,
      methods: ['email_code' as const],
      passkey_enrollment: 'offer' as const,
      max_attempts: 3,
      updated_at: '2026-12-01T09:00:00Z',
    };
    const body = flowDefinitionRequest({ ...flowValues(base), passkey_enrollment: '' }, base);
    expect(body).toEqual({ enabled: true, methods: ['email_code'], max_attempts: 3 });
    const signIn = { ...base, type: 'sign_in' as const, registration_enabled: true };
    expect(flowDefinitionRequest({ ...flowValues(signIn), registration_enabled: false }, signIn)).toMatchObject({
      registration_enabled: false,
      passkey_enrollment: 'offer',
    });
  });
});

describe('routes of the configuration pages', () => {
  const routes: Route[] = [
    { name: 'themes', tenantId: 't 1' },
    { name: 'theme-new', tenantId: 't1' },
    { name: 'theme', tenantId: 't1', themeId: 'thm/1' },
    { name: 'risk-policy', tenantId: 't1' },
    { name: 'flow-definitions', tenantId: 't1' },
    { name: 'flow-definition', tenantId: 't1', flowType: 'recovery' },
    { name: 'webhooks', tenantId: 't1' },
    { name: 'webhook-new', tenantId: 't1' },
    { name: 'webhook', tenantId: 't1', webhookId: 'whk_1' },
  ];

  it.each(routes)('parses the href of $name', (route) => {
    expect(parseHash(routeHref(route))).toEqual(route);
  });

  it('does not accept an unknown flow type or more segments', () => {
    expect(parseHash('#/tenants/t1/flow-definitions/magic')).toEqual({ name: 'not-found' });
    expect(parseHash('#/tenants/t1/risk-policy/x')).toEqual({ name: 'not-found' });
  });
});
