import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlowClient, type Flow, type Theme } from '@oathid/flow';
import '../src/index';
import type { OathIDFlowElement } from '../src/index';

/*
 * The component applies the light colors of the theme of the tenant in the light mode, and
 * the dark colors (tokens_dark) in the dark mode. It applies the theme again when the color
 * scheme of the system changes.
 */

const step = {
  name: 'identifier',
  nodes: [
    { type: 'input', name: 'identifier', input_type: 'email', required: true, label: { key: 'field.identifier', text: 'Email address' } },
    { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' } },
  ],
  messages: [],
};

const flow: Flow = { id: 'flw_1', type: 'sign_in', state: 'active', csrf_token: 'c', step, result: null } as Flow;

/* A MediaQueryList of the query (prefers-color-scheme: dark) that a test can change. */
function fakeScheme(dark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: dark,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal('matchMedia', () => query);
  return {
    set(next: boolean) {
      query.matches = next;
      for (const listener of listeners) listener();
    },
  };
}

async function mount(theme: Theme): Promise<OathIDFlowElement> {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.get = vi.fn(async () => flow);
  client.theme = vi.fn(async () => theme);
  const el = document.createElement('oathid-sign-in') as OathIDFlowElement;
  el.client = client;
  el.setAttribute('flow', 'flw_1');
  document.body.append(el);
  await vi.waitFor(() => expect(el.style.getPropertyValue('--oathid-radius')).toBe('8px'));
  return el;
}

const value = (el: HTMLElement, name: string) => el.style.getPropertyValue(`--oathid-${name}`);

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.removeAttribute('data-oathid-theme');
  vi.unstubAllGlobals();
});

describe('the theme of the tenant and the color scheme', () => {
  const theme: Theme = {
    id: 'thm_acme',
    tokens: { 'color-primary': '#0b5fff', 'color-surface': '#ffffff', radius: '8px' },
    tokens_dark: { 'color-primary': '#8ab4ff', 'color-surface': '#1a1a2e' },
  };

  it('applies the dark colors in the dark mode', async () => {
    fakeScheme(true);
    const el = await mount(theme);
    expect(value(el, 'color-primary')).toBe('#8ab4ff');
    expect(value(el, 'color-surface')).toBe('#1a1a2e');
  });

  it('applies the theme again when the color scheme changes', async () => {
    const scheme = fakeScheme(false);
    const el = await mount(theme);
    expect(value(el, 'color-primary')).toBe('#0b5fff');
    scheme.set(true);
    expect(value(el, 'color-primary')).toBe('#8ab4ff');
    expect(value(el, 'color-surface')).toBe('#1a1a2e');
    scheme.set(false);
    expect(value(el, 'color-primary')).toBe('#0b5fff');
    expect(value(el, 'radius')).toBe('8px');
  });

  it('applies the theme again when the page changes data-oathid-theme', async () => {
    fakeScheme(false);
    const el = await mount(theme);
    expect(value(el, 'color-primary')).toBe('#0b5fff');
    document.documentElement.setAttribute('data-oathid-theme', 'dark');
    await vi.waitFor(() => expect(value(el, 'color-primary')).toBe('#8ab4ff'));
    document.documentElement.setAttribute('data-oathid-theme', 'light');
    await vi.waitFor(() => expect(value(el, 'color-primary')).toBe('#0b5fff'));
  });

  it('removes the light colors in the dark mode if the theme has no dark set', async () => {
    const scheme = fakeScheme(false);
    const el = await mount({ id: 'default', tokens: { 'color-primary': '#0b5fff', radius: '8px' } });
    expect(value(el, 'color-primary')).toBe('#0b5fff');
    scheme.set(true);
    expect(value(el, 'color-primary')).toBe('');
    expect(value(el, 'radius')).toBe('8px');
  });
});
