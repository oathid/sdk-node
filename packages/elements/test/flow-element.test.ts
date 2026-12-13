import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlowClient, type Flow } from '@oathid/flow';
import '../src/index.js';
import { collectValues, fieldId, isKnownNode, isSecondaryButton, safeRedirect, type OathIDFlowElement } from '../src/index.js';

const step = {
  name: 'identifier',
  nodes: [
    { type: 'input', name: 'identifier', input_type: 'email', required: true, label: { key: 'field.identifier', text: 'Email address' }, messages: [] },
    { type: 'input', name: 'remember', input_type: 'checkbox', label: { key: 'field.remember', text: 'Remember me' } },
    { type: 'input', name: 'state', input_type: 'hidden', value: 'abc' },
    { type: 'future_node', name: 'x' },
    { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' } },
  ],
  messages: [],
};

const flow = (extra: Partial<Flow> = {}): Flow => ({ id: 'flw_1', type: 'sign_in', state: 'active', csrf_token: 'c', step, result: null, ...extra });

function fakeClient(get: () => Promise<Flow>, submit?: (f: Flow, v: Record<string, unknown>) => Promise<Flow>) {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.get = vi.fn(get);
  client.theme = vi.fn(async () => ({}));
  if (submit) {
    client.submit = vi.fn(submit) as unknown as FlowClient['submit'];
  }
  return client;
}

async function mount(client: FlowClient, attrs: Record<string, string> = { flow: 'flw_1' }) {
  const el = document.createElement('oathid-sign-in') as OathIDFlowElement;
  el.client = client;
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  document.body.append(el);
  await vi.waitFor(() => expect(el.querySelector('form')).not.toBeNull());
  return el;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('helpers', () => {
  it('ignores unknown node types', () => {
    expect(step.nodes.filter(isKnownNode).map((n) => n.type)).toEqual(['input', 'input', 'input', 'button']);
  });

  it('finds secondary buttons by variant, then by value', () => {
    const button = (value: string, variant?: string) => ({
      type: 'button' as const,
      name: 'action',
      value,
      ...(variant ? { attributes: { variant } } : {}),
    });
    expect(isSecondaryButton(button('resend'))).toBe(true);
    expect(isSecondaryButton(button('skip'))).toBe(true);
    expect(isSecondaryButton(button('email_code'))).toBe(false);
    expect(isSecondaryButton(button('resend', 'primary'))).toBe(false);
    expect(isSecondaryButton(button('submit', 'secondary'))).toBe(true);
  });

  it('makes safe IDs', () => {
    expect(fieldId('p', 'traits.email')).toBe('p-traits_email');
  });

  it('accepts only http and https redirects', () => {
    expect(safeRedirect('https://app.example.com/x')).toBe('https://app.example.com/x');
    expect(safeRedirect('javascript:alert(1)')).toBeUndefined();
    expect(safeRedirect('data:text/html,x')).toBeUndefined();
    expect(safeRedirect(null)).toBeUndefined();
  });
});

describe('<oathid-sign-in>', () => {
  it('renders the nodes with labels and ignores unknown nodes', async () => {
    const el = await mount(fakeClient(async () => flow()));
    const input = el.querySelector<HTMLInputElement>('input[name="identifier"]')!;
    expect(input.type).toBe('email');
    expect(input.required).toBe(true);
    expect(el.querySelector(`label[for="${input.id}"]`)?.textContent).toBe('Email address');
    expect(el.querySelector('input[name="state"]')?.getAttribute('type')).toBe('hidden');
    expect(el.querySelector('[name="x"]')).toBeNull();
    expect(el.querySelector('button[name="method"]')?.textContent?.trim()).toBe('Email me a code');
    expect(el.querySelector('h1')?.textContent).toBe('Sign in');
  });

  it('collects the values of the form with the button', async () => {
    const el = await mount(fakeClient(async () => flow()));
    const form = el.querySelector('form')!;
    el.querySelector<HTMLInputElement>('input[name="identifier"]')!.value = 'ada@example.com';
    el.querySelector<HTMLInputElement>('input[name="remember"]')!.checked = true;
    const button = el.querySelector<HTMLButtonElement>('button[name="method"]')!;
    expect(collectValues(step as Flow['step'] & object, form, button)).toEqual({
      identifier: 'ada@example.com',
      remember: true,
      state: 'abc',
      method: 'email_code',
    });
  });

  it('shows the field messages and marks the field as not correct', async () => {
    const invalid = structuredClone(step);
    invalid.nodes[0]!.messages = [{ key: 'error.identifier', text: 'Type a correct email address.', type: 'error' }] as never;
    const el = await mount(fakeClient(async () => flow({ step: invalid as Flow['step'] })));
    const input = el.querySelector<HTMLInputElement>('input[name="identifier"]')!;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const described = el.querySelector(`#${input.getAttribute('aria-describedby')}`);
    expect(described?.textContent).toContain('Type a correct email address.');
  });

  it('shows the start-again action when the flow expired', async () => {
    const el = document.createElement('oathid-sign-in') as OathIDFlowElement;
    el.client = fakeClient(async () => flow({ state: 'expired', step: null, client_id: 'cli_sample' }));
    el.setAttribute('flow', 'flw_1');
    document.body.append(el);
    await vi.waitFor(() => expect(el.querySelector('[role="alert"]')?.textContent).toBe('This page expired. Start again.'));
    expect(el.querySelector('button')?.textContent?.trim()).toBe('Start again');
  });

  it('sends a complete event that can stop the redirect', async () => {
    const done = flow({ state: 'completed', step: null, result: { type: 'session', redirect_to: 'https://app.example.com/' } });
    const el = document.createElement('oathid-sign-in') as OathIDFlowElement;
    el.client = fakeClient(async () => done);
    el.setAttribute('flow', 'flw_1');
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, href: 'http://localhost/', assign });
    const events: unknown[] = [];
    el.addEventListener('oathid-complete', (e) => {
      events.push((e as CustomEvent).detail);
      e.preventDefault();
    });
    document.body.append(el);
    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(assign).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
