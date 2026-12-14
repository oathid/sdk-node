import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmailCodeLockedError, FlowClient, isPasskeySupported, type Flow, type Step } from '@oathid/flow';
import '../src/index';
import { DEFAULT_TEXTS, isPasskeyCreationStep, withoutPasskeyCreation, type OathIDFlowElement } from '../src/index';

/*
 * A browser without WebAuthn (oathid/sdk-node#54): no text points to a passkey that the
 * person cannot use. The test environment happy-dom has no WebAuthn API. The function
 * withWebAuthn() adds a fake API.
 */

const creationOptions = {
  rp: { id: 'localhost', name: 'OathID' },
  user: { id: 'dXNlcg', name: 'ada@example.com', displayName: 'ada@example.com' },
  challenge: 'ZW5yb2xs',
  pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
};

const offer = { type: 'text', name: 'passkey_offer', text: { key: 'info.passkey_offer', text: 'Add a passkey to sign in faster next time.', type: 'info' } };
const createNode = { type: 'passkey', name: 'passkey', ceremony: 'create', mediation: 'optional', options: creationOptions, messages: [] };
const skip = { type: 'button', name: 'action', value: 'skip', label: { key: 'button.skip', text: 'Not now' }, messages: [] };

const step = (nodes: unknown[], name = 'passkey_enroll'): Step => ({ name, nodes, messages: [] }) as unknown as Step;
const enrollStep = (extra: unknown[] = []) => step([offer, createNode, ...extra, skip]);

const NOTICE = DEFAULT_TEXTS['info.passkey_unsupported']!;
const notice = { key: 'info.passkey_unsupported', text: NOTICE, type: 'info' };

function withWebAuthn(): void {
  vi.stubGlobal('PublicKeyCredential', class PublicKeyCredential {});
  vi.spyOn(navigator, 'credentials', 'get').mockReturnValue({ get: vi.fn(), create: vi.fn() } as unknown as CredentialsContainer);
  expect(isPasskeySupported()).toBe(true);
}

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('isPasskeyCreationStep', () => {
  it('is true for a step with a passkey creation, texts, hidden inputs and secondary buttons', () => {
    expect(isPasskeyCreationStep(enrollStep())).toBe(true);
    expect(isPasskeyCreationStep(enrollStep([{ type: 'input', name: 'csrf_hint', input_type: 'hidden', value: 'x' }]))).toBe(true);
    expect(isPasskeyCreationStep(step([createNode]))).toBe(true);
    expect(isPasskeyCreationStep(step([createNode, { type: 'button', name: 'action', value: 'cancel' }]))).toBe(true);
  });

  it('does not depend on the step name or on the node names', () => {
    expect(isPasskeyCreationStep(step([{ ...offer, name: 'x' }, { ...createNode, name: 'y' }, { ...skip, name: 'z' }], 'add_key'))).toBe(true);
  });

  it('uses the form of the options when the passkey node has no ceremony', () => {
    const { ceremony: _ceremony, ...withoutCeremony } = createNode;
    expect(isPasskeyCreationStep(step([withoutCeremony, skip]))).toBe(true);
  });

  it('ignores node types that the renderer does not know', () => {
    expect(isPasskeyCreationStep(enrollStep([{ type: 'future_node', name: 'f' }]))).toBe(true);
  });

  it('is false for a step without a passkey creation', () => {
    expect(isPasskeyCreationStep(step([offer, skip]))).toBe(false);
    expect(isPasskeyCreationStep(step([]))).toBe(false);
  });

  it('is false if the step has a different purpose', () => {
    const others: Array<[string, unknown]> = [
      ['a field', { type: 'input', name: 'traits.email', input_type: 'email', label: { key: 'field.email', text: 'Email address' } }],
      ['a passkey sign-in', { type: 'passkey', name: 'login', ceremony: 'get', options: { challenge: 'Yw' } }],
      ['a primary button', { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' } }],
      ['a button that is primary by its variant', { ...skip, attributes: { variant: 'primary' } }],
      ['an image', { type: 'image', name: 'totp_qr', src: 'https://example.com/qr.png' }],
      ['a redirect', { type: 'redirect', name: 'upstream_x', url: 'https://example.com/' }],
      ['a text with values', { type: 'text', name: 'recovery_codes', text: { key: 'info.recovery_codes', text: 'Codes' }, values: ['a-b'] }],
    ];
    for (const [name, node] of others) {
      expect(isPasskeyCreationStep(enrollStep([node])), name).toBe(false);
    }
  });
});

describe('withoutPasskeyCreation', () => {
  it('puts the notice in place of the texts, removes the passkey nodes and makes skip "Continue"', () => {
    const hidden = { type: 'input', name: 'csrf_hint', input_type: 'hidden', value: 'x' };
    const second = { type: 'text', name: 'more', text: { key: 'info.more', text: 'Passkeys are safe.', type: 'info' } };
    const shown = withoutPasskeyCreation(step([offer, second, createNode, hidden, skip]), notice);
    expect(shown.nodes).toEqual([
      { type: 'text', name: 'passkey_unsupported', text: notice },
      hidden,
      { ...skip, label: { key: 'button.continue', text: 'Continue' }, attributes: { variant: 'primary' } },
    ]);
  });

  it('keeps an error text, and puts the notice at the first passkey node if the step has no other text', () => {
    const error = { type: 'text', name: 'failed', text: { key: 'error.x', text: 'An error.', type: 'error' } };
    expect(withoutPasskeyCreation(step([createNode, error, skip]), notice).nodes.map((n) => n.name)).toEqual(['passkey_unsupported', 'failed', 'action']);
    expect(withoutPasskeyCreation(step([error, createNode, skip]), notice).nodes.map((n) => n.name)).toEqual(['failed', 'passkey_unsupported', 'action']);
  });

  it('gives the notice the group of the text that it replaces, else of the first passkey node', () => {
    const grouped = withoutPasskeyCreation(step([{ ...offer, group: 'passkey' }, { ...createNode, group: 'passkey' }, { ...skip, group: 'other' }]), notice);
    expect(grouped.nodes[0]).toEqual({ type: 'text', name: 'passkey_unsupported', text: notice, group: 'passkey' });
    const noText = withoutPasskeyCreation(step([{ ...createNode, group: 'add' }, skip]), notice);
    expect(noText.nodes[0]).toEqual({ type: 'text', name: 'passkey_unsupported', text: notice, group: 'add' });
    expect(withoutPasskeyCreation(enrollStep(), notice).nodes[0]).not.toHaveProperty('group');
  });

  it('makes the first button primary and keeps its label if the step has no skip button', () => {
    const cancel = { type: 'button', name: 'action', value: 'cancel', label: { key: 'button.cancel', text: 'Cancel' } };
    const back = { type: 'button', name: 'action', value: 'back', label: { key: 'button.back', text: 'Back' } };
    const shown = withoutPasskeyCreation(step([offer, createNode, cancel, back]), notice);
    expect(shown.nodes.slice(1)).toEqual([{ ...cancel, attributes: { variant: 'primary' } }, back]);
  });

  it('does not change the step that it gets', () => {
    const original = enrollStep();
    const copy = structuredClone(original);
    withoutPasskeyCreation(original, notice);
    expect(original).toEqual(copy);
  });
});

/* The flow element. */

const flow = (stepValue: unknown, extra: Partial<Flow> = {}): Flow =>
  ({ id: 'flw_1', type: 'sign_in', state: 'active', csrf_token: 'c', client_id: 'cli_1', step: stepValue, result: null, ...extra }) as Flow;

function fakeClient(get: () => Promise<Flow>, submit?: (f: Flow, values: Record<string, unknown>) => Promise<Flow>) {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.get = vi.fn(get);
  client.theme = vi.fn(async () => ({}));
  if (submit) {
    client.submit = vi.fn(submit) as unknown as FlowClient['submit'];
  }
  return client;
}

async function mount(tag: string, client: FlowClient, attrs: Record<string, string> = { flow: 'flw_1' }) {
  const el = document.createElement(tag) as OathIDFlowElement;
  el.client = client;
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  document.body.append(el);
  await vi.waitFor(() => expect(el.querySelector('form')).not.toBeNull());
  await el.updateComplete;
  return el;
}

const buttons = (el: Element) => Array.from(el.querySelectorAll<HTMLButtonElement>('.oathid-card button'));
/* The texts of the card that tell about a passkey. */
const passkeyTexts = (el: Element) =>
  Array.from(el.querySelectorAll('.oathid-card p, .oathid-card button, .oathid-card a, .oathid-card li'))
    .map((e) => e.textContent!.trim())
    .filter((text) => /passkey/i.test(text));

describe('the passkey_enroll step', () => {
  it('without WebAuthn: tells that this browser cannot use passkeys, and "Continue" sends skip', async () => {
    const submit = vi.fn(async () => flow(null, { state: 'completed', result: { type: 'session', redirect_to: null } }));
    const el = await mount('oathid-sign-in', fakeClient(async () => flow(enrollStep()), submit));
    expect(passkeyTexts(el)).toEqual([NOTICE]);
    expect(el.textContent).not.toContain('Add a passkey to sign in faster next time.');
    const [button, ...rest] = buttons(el);
    expect(rest).toEqual([]);
    expect(button!.textContent!.trim()).toBe('Continue');
    expect(button!.className).toContain('oathid-button-primary');
    expect([button!.name, button!.value, button!.type]).toEqual(['action', 'skip', 'submit']);
    el.querySelector('form')!.requestSubmit(button);
    await vi.waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect((submit.mock.calls[0] as unknown[])[1]).toEqual({ action: 'skip' });
  });

  it('without WebAuthn: the recovery flow keeps the text that the account is recovered', async () => {
    const recovered = { ...offer, text: { key: 'info.recovery_passkey_offer', text: 'Your account is recovered. Add a passkey to sign in next time.', type: 'info' } };
    const el = await mount('oathid-recovery', fakeClient(async () => flow(step([recovered, createNode, skip]), { type: 'recovery' })));
    expect(passkeyTexts(el)).toEqual([DEFAULT_TEXTS['info.recovery.passkey_unsupported']]);
    expect(el.querySelector('.oathid-text')!.textContent).toMatch(/^Your account is recovered\. This browser cannot use passkeys\./);
  });

  const themeCases: Array<[string, Record<string, string | Record<string, string>>, string]> = [
    ['a theme text for info.passkey_unsupported', { 'info.passkey_unsupported': 'Passkeys do not work here.' }, 'Passkeys do not work here.'],
    ['a theme text for the language of the page', { en: { 'info.passkey_unsupported': 'Passkeys do not work here.' } }, 'Passkeys do not work here.'],
    [
      'a theme text for the two keys',
      { 'info.passkey_unsupported': 'Passkeys do not work here.', 'info.recovery.passkey_unsupported': 'Recovered. Passkeys do not work here.' },
      'Recovered. Passkeys do not work here.',
    ],
  ];
  for (const [name, texts, expected] of themeCases) {
    it(`without WebAuthn: in the recovery flow, ${name} replaces the default notice`, async () => {
      const client = fakeClient(async () => flow(enrollStep(), { type: 'recovery' }));
      client.theme = vi.fn(async () => ({ texts }));
      const el = await mount('oathid-recovery', client);
      await vi.waitFor(() => expect(el.querySelector('.oathid-text')!.textContent).toBe(expected));
    });
  }

  it('without WebAuthn: a theme text replaces the notice', async () => {
    const client = fakeClient(async () => flow(enrollStep()));
    client.theme = vi.fn(async () => ({ texts: { 'info.passkey_unsupported': 'Passkeys do not work here.' } }));
    const el = await mount('oathid-sign-in', client);
    await vi.waitFor(() => expect(el.querySelector('.oathid-text')!.textContent).toBe('Passkeys do not work here.'));
  });

  it('without WebAuthn: a step with a different purpose stays unchanged', async () => {
    const field = { type: 'input', name: 'traits.email', input_type: 'email', label: { key: 'field.email', text: 'Email address' }, messages: [] };
    const el = await mount('oathid-sign-in', fakeClient(async () => flow(enrollStep([field]))));
    expect(el.textContent).toContain('Add a passkey to sign in faster next time.');
    expect(el.textContent).not.toContain(NOTICE);
  });

  it('with WebAuthn: shows the offer, the passkey action as the primary action and "Not now"', async () => {
    withWebAuthn();
    const el = await mount('oathid-sign-in', fakeClient(async () => flow(enrollStep())));
    expect(el.textContent).toContain('Add a passkey to sign in faster next time.');
    expect(el.textContent).not.toContain(NOTICE);
    expect(buttons(el).map((b) => [b.textContent!.trim(), b.className.includes('oathid-button-primary')])).toEqual([
      ['Add a passkey', true],
      ['Not now', false],
    ]);
  });
});

describe('the email_code_locked banner', () => {
  const codeStep = step(
    [
      { type: 'input', name: 'code', input_type: 'code', required: true, label: { key: 'field.code', text: 'Code' }, messages: [] },
      { type: 'button', name: 'action', value: 'resend', label: { key: 'button.resend', text: 'Send a new code' } },
    ],
    'code',
  );
  const lockedTitle = 'Too many incorrect codes for this email address. Sign in with a passkey, or try again after some time.';
  const locked = () =>
    Promise.reject(
      new EmailCodeLockedError(
        { type: 'https://docs.oathid.dev/errors/email_code_locked', title: lockedTitle, status: 429, code: 'email_code_locked' } as never,
        429,
      ),
    );

  async function lockedBanner(attrs: Record<string, string>) {
    const el = await mount('oathid-sign-in', fakeClient(async () => flow(codeStep), locked), attrs);
    el.querySelector<HTMLInputElement>('input[name="code"]')!.value = '000000';
    el.querySelector('form')!.requestSubmit();
    await vi.waitFor(() => expect(el.querySelector('[role="alert"]')).not.toBeNull());
    await el.updateComplete;
    return el;
  }

  it('without WebAuthn: tells the person to wait or to recover the account, with the recovery link', async () => {
    const el = await lockedBanner({ flow: 'flw_1', 'recovery-href': '/recovery' });
    expect(el.querySelector('[role="alert"]')!.textContent).toBe(DEFAULT_TEXTS['error.email_code_locked.no_passkey']);
    expect(el.querySelectorAll('a[data-action="recovery"]')).toHaveLength(1);
    expect(passkeyTexts(el)).toEqual([]);
  });

  it('without WebAuthn and without the recovery: tells the person to wait', async () => {
    const el = await lockedBanner({ flow: 'flw_1' });
    expect(el.querySelector('[role="alert"]')!.textContent).toBe(DEFAULT_TEXTS['error.email_code_locked.wait']);
    expect(el.querySelector('a[data-action="recovery"]')).toBeNull();
    expect(passkeyTexts(el)).toEqual([]);
  });

  it('with WebAuthn: shows the text of the server, the passkey sign-in and the recovery link as before', async () => {
    withWebAuthn();
    const el = await lockedBanner({ flow: 'flw_1', 'recovery-href': '/recovery' });
    expect(el.querySelector('[role="alert"]')!.textContent).toBe(lockedTitle);
    expect(buttons(el).some((b) => b.textContent!.trim() === 'Sign in with a passkey')).toBe(true);
    expect(el.querySelectorAll('a[data-action="recovery"]')).toHaveLength(1);
  });
});
