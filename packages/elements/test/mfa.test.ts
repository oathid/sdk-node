import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { FlowClient, type Flow, type Step } from '@oathid/flow';
import '../src/index';
import {
  DEFAULT_TEXTS,
  ELEMENTS,
  OathIDStepUpElement,
  collectValues,
  createTranslator,
  renderNodes,
  textValues,
  type OathIDFlowElement,
  type RenderContext,
} from '../src/index';

/* The text node with values, the second-factor step and the step-up flow (oathid/sdk-node#8). */

const CODES = ['7kq2-m9xd-p4wn-8rtc', 'h3zb-6ylf-c8vj-2qse', 'n5ga-4ukw-r9td-3xmb'];

const codesNode = (extra: Record<string, unknown> = {}) => ({
  type: 'text',
  name: 'recovery_codes',
  text: { key: 'info.recovery_codes', text: 'Keep these recovery codes in a safe place.' },
  values: CODES,
  ...extra,
});

const options = { challenge: 'Y2hhbGxlbmdl', rpId: 'localhost', allowCredentials: [], userVerification: 'preferred' };

/* The second-factor step of the Flow API (Preview 2): a passkey, a TOTP code and the recovery-code button. */
const secondFactorNodes = (): Array<Record<string, unknown>> => [
  { type: 'passkey', name: 'passkey', group: 'passkey', ceremony: 'get', mediation: 'optional', options, label: { key: 'button.security_key', text: 'Use a passkey or a security key' }, messages: [] },
  { type: 'input', name: 'totp_code', group: 'totp', input_type: 'code', required: true, label: { key: 'field.totp_code', text: 'Code from the authenticator app' }, messages: [] },
  { type: 'button', name: 'method', value: 'totp', group: 'totp', label: { key: 'button.continue', text: 'Continue' }, messages: [] },
  { type: 'button', name: 'method', value: 'recovery_code', group: 'recovery_code', label: { key: 'button.use_recovery_code', text: 'Use a recovery code' }, messages: [] },
];

function ctx(extra: Partial<RenderContext> = {}): RenderContext {
  return {
    idPrefix: 't',
    t: createTranslator({ lang: 'en' }),
    busy: false,
    passkeySupported: true,
    onPasskey: () => undefined,
    ...extra,
  };
}

function renderStep(nodes: unknown[], context: RenderContext = ctx()): { root: HTMLElement; step: Step } {
  const step = { name: 's', nodes, messages: [] } as Step;
  const root = document.createElement('form');
  document.body.append(root);
  render(renderNodes(step, context), root);
  return { root, step };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('text node with values', () => {
  it('shows the text, then the values as a list that is not translated', () => {
    const { root } = renderStep([codesNode()], ctx({ onCopy: () => undefined }));
    const text = root.querySelector('p.oathid-text')!;
    expect(text.textContent).toBe('Keep these recovery codes in a safe place.');
    const list = root.querySelector('ul.oathid-values')!;
    expect(list.getAttribute('translate')).toBe('no');
    expect(list.getAttribute('aria-labelledby')).toBe(text.id);
    expect([...list.querySelectorAll('li')].map((li) => li.textContent)).toEqual(CODES);
  });

  it('has one copy button that copies all values, one value on each line', () => {
    const onCopy = vi.fn();
    const { root } = renderStep([codesNode()], ctx({ onCopy }));
    const buttons = root.querySelectorAll('button');
    expect(buttons).toHaveLength(1);
    const copy = buttons[0]!;
    expect(copy.type).toBe('button');
    expect(copy.textContent!.trim()).toBe('Copy all');
    expect(copy.getAttribute('aria-describedby')).toBe(root.querySelector('p.oathid-text')!.id);
    copy.click();
    expect(onCopy).toHaveBeenCalledWith(CODES.join('\n'));
  });

  it('shows no copy button without a copy handler', () => {
    const { root } = renderStep([codesNode()]);
    expect(root.querySelector('ul.oathid-values')).not.toBeNull();
    expect(root.querySelector('button')).toBeNull();
  });

  it('gives each text node without a name its own IDs', () => {
    const { root } = renderStep([codesNode({ name: undefined }), codesNode({ name: undefined })], ctx({ onCopy: () => undefined }));
    const ids = [...root.querySelectorAll('p.oathid-text')].map((p) => p.id);
    expect(new Set(ids).size).toBe(2);
    const lists = [...root.querySelectorAll('ul')];
    expect(lists.map((l) => l.getAttribute('aria-labelledby'))).toEqual(ids);
  });

  it('shows a normal text if the values are missing or empty', () => {
    expect(renderStep([codesNode({ values: undefined })]).root.querySelector('ul')).toBeNull();
    expect(renderStep([codesNode({ values: [] })]).root.querySelector('ul')).toBeNull();
    expect(textValues(codesNode({ values: ['A', '', 3, null, 'B'] }) as never)).toEqual(['A', 'B']);
  });

  it('adds no submit button and no field value', () => {
    const { root, step } = renderStep([
      codesNode(),
      { type: 'button', name: 'action', value: 'done', label: { key: 'button.recovery_codes_saved', text: 'I saved the codes' } },
    ], ctx({ onCopy: () => undefined }));
    const submits = root.querySelectorAll('button[type="submit"]');
    expect(submits).toHaveLength(1);
    expect(submits[0]!.className).toContain('oathid-button-primary');
    expect(collectValues(step, root as HTMLFormElement, submits[0] as HTMLElement)).toEqual({ action: 'done' });
  });
});

describe('second-factor step', () => {
  it('makes the TOTP submit the primary action and the first submit button, and the passkey secondary', () => {
    const { root } = renderStep(secondFactorNodes());
    const buttons = [...root.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent!.trim())).toEqual(['Use a passkey or a security key', 'Continue', 'Use a recovery code']);
    expect(buttons[0]!.type).toBe('button');
    expect(buttons[0]!.className).toContain('oathid-button-secondary');
    expect(buttons[1]!.className).toContain('oathid-button-primary');
    expect(buttons[2]!.className).toContain('oathid-button-secondary');
    /* Enter in a field uses the first submit button of the form. */
    expect(root.querySelector('button[type="submit"]')).toBe(buttons[1]);
  });

  it('sends the code with method=totp on Enter, and only the button value for a recovery code', () => {
    const { root, step } = renderStep(secondFactorNodes());
    (root.querySelector('input[name="totp_code"]') as HTMLInputElement).value = '123456';
    const [, submit, recovery] = [...root.querySelectorAll('button')];
    expect(collectValues(step, root as HTMLFormElement, submit as HTMLElement)).toEqual({ totp_code: '123456', method: 'totp' });
    expect(collectValues(step, root as HTMLFormElement, recovery as HTMLElement)).toEqual({ method: 'recovery_code' });
  });

  it('puts the added Continue after the code field when the passkey comes first', () => {
    const nodes = secondFactorNodes().filter((n) => n.value !== 'totp');
    const { root } = renderStep(nodes);
    const order = [...root.querySelectorAll('button, input')].map((el) => (el.tagName === 'INPUT' ? 'input' : el.textContent!.trim()));
    expect(order).toEqual(['Use a passkey or a security key', 'input', 'Continue', 'Use a recovery code']);
    const submit = root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.className).toContain('oathid-button-primary');
    expect(root.querySelector('[data-passkey]')!.className).toContain('oathid-button-secondary');
    (root.querySelector('input[name="totp_code"]') as HTMLInputElement).value = '123456';
    expect(collectValues({ name: 's', nodes, messages: [] } as unknown as Step, root as HTMLFormElement, submit)).toEqual({ totp_code: '123456' });
  });

  it('keeps a passkey primary in a step with a field, no code field and only secondary buttons', () => {
    const { root } = renderStep([
      { type: 'input', name: 'traits.email', input_type: 'email', label: { key: 'field.email', text: 'Email address' }, messages: [] },
      { type: 'passkey', name: 'passkey', ceremony: 'create', options: { rp: { name: 'x' }, user: { id: 'dQ', name: 'a', displayName: 'a' }, challenge: 'Yw', pubKeyCredParams: [] }, messages: [] },
      { type: 'button', name: 'action', value: 'skip', label: { key: 'button.skip', text: 'Not now' } },
    ]);
    expect([...root.querySelectorAll('button')].map((b) => b.textContent!.trim())).toEqual(['Add a passkey', 'Continue', 'Not now']);
    expect(root.querySelector('[data-passkey]')!.className).toContain('oathid-button-primary');
    expect(root.querySelector('button[type="submit"]')!.className).toContain('oathid-button-secondary');
  });

  it('does not make a button with the value recovery_code and an other name secondary', () => {
    const { root, step } = renderStep([
      { type: 'input', name: 'recovery_code', input_type: 'text', label: { key: 'field.recovery_code', text: 'Recovery code' }, messages: [] },
      { type: 'button', name: 'action', value: 'recovery_code', label: { key: 'button.continue', text: 'Continue' } },
    ]);
    (root.querySelector('input') as HTMLInputElement).value = 'abcd';
    expect(collectValues(step, root as HTMLFormElement, root.querySelector('button'))).toEqual({ recovery_code: 'abcd', action: 'recovery_code' });
  });

  it('sends the fields with method=recovery_code in a step without a code field, for example the recovery identifier', () => {
    const { root, step } = renderStep([
      { type: 'input', name: 'identifier', input_type: 'email', label: { key: 'field.identifier', text: 'Email address' }, messages: [] },
      { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' } },
      { type: 'button', name: 'method', value: 'recovery_code', label: { key: 'button.use_recovery_code', text: 'Use a recovery code' } },
    ]);
    (root.querySelector('input') as HTMLInputElement).value = 'ada@example.com';
    const recovery = root.querySelector<HTMLButtonElement>('button[value="recovery_code"]')!;
    expect(recovery.dataset.secondary).toBe('false');
    expect(collectValues(step, root as HTMLFormElement, recovery)).toEqual({ identifier: 'ada@example.com', method: 'recovery_code' });
  });

  it('makes the passkey the primary action in a step without a field', () => {
    const { root } = renderStep([secondFactorNodes()[0]]);
    expect(root.querySelector('[data-passkey]')!.className).toContain('oathid-button-primary');
  });

  it('keeps the passkey primary in a step with fields but no code field', () => {
    const { root } = renderStep([
      { type: 'input', name: 'traits.email', input_type: 'email', label: { key: 'field.email', text: 'Email address' }, messages: [] },
      { type: 'passkey', name: 'passkey', ceremony: 'create', options: { rp: { name: 'x' }, user: { id: 'dQ', name: 'a', displayName: 'a' }, challenge: 'Yw', pubKeyCredParams: [] }, messages: [] },
      { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' } },
    ]);
    expect(root.querySelector('[data-passkey]')!.className).toContain('oathid-button-primary');
    expect(root.querySelector('button[value="email_code"]')!.className).toContain('oathid-button-secondary');
  });

  it('shows the code submit only when the browser has no passkeys', () => {
    const { root } = renderStep(secondFactorNodes(), ctx({ passkeySupported: false }));
    expect([...root.querySelectorAll('button')].map((b) => b.textContent!.trim())).toEqual(['Continue', 'Use a recovery code']);
  });

  it('shows a text node of the type error as an alert', () => {
    const { root } = renderStep([
      { type: 'text', name: 'step_up_unavailable', text: { key: 'error.acr_unavailable', text: 'No method.', type: 'error' } },
    ]);
    const alert = root.querySelector('[role="alert"]')!;
    expect(alert.textContent).toBe('No method.');
    expect(alert.className).toContain('oathid-message-error');
  });
});

describe('<oathid-step-up>', () => {
  it('is registered and starts a step_up flow', async () => {
    expect(ELEMENTS['oathid-step-up']).toBe(OathIDStepUpElement);
    expect(customElements.get('oathid-step-up')).toBe(OathIDStepUpElement);
    const flow: Flow = {
      id: 'flw_su',
      type: 'step_up',
      state: 'active',
      client_id: 'cli_sample',
      step: { name: 'step_up', nodes: secondFactorNodes() as never, messages: [] },
      result: null,
    };
    const client = new FlowClient({ fetch: async () => new Response('{}') });
    client.start = vi.fn(async () => flow);
    client.theme = vi.fn(async () => ({}));
    const el = document.createElement('oathid-step-up') as OathIDFlowElement;
    el.client = client;
    el.setAttribute('client-id', 'cli_sample');
    el.setAttribute('auto-start', '');
    document.body.append(el);
    await vi.waitFor(() => expect(el.querySelector('input[name="totp_code"]')).not.toBeNull());
    expect(client.start).toHaveBeenCalledWith(expect.objectContaining({ type: 'step_up', client_id: 'cli_sample' }));
    expect(el.querySelector('h1')!.textContent).toBe(DEFAULT_TEXTS['title.step_up']);
  });

  it('gives the step-up title to a step_up flow in the sign-in component', async () => {
    const flow: Flow = { id: 'flw_su', type: 'step_up', state: 'active', step: { name: 'step_up', nodes: secondFactorNodes() as never, messages: [] }, result: null };
    const client = new FlowClient({ fetch: async () => new Response('{}') });
    client.get = vi.fn(async () => flow);
    client.theme = vi.fn(async () => ({}));
    const el = document.createElement('oathid-sign-in') as OathIDFlowElement;
    el.client = client;
    el.setAttribute('flow', 'flw_su');
    document.body.append(el);
    await vi.waitFor(() => expect(el.querySelector('h1')!.textContent).toBe('Confirm that it is you'));
  });
});

describe('the flow component and the recovery codes', () => {
  it('copies all codes, and keeps them nowhere after the step changes', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...globalThis.navigator, clipboard: { writeText } });
    const flow: Flow = {
      id: 'flw_set',
      type: 'settings',
      state: 'active',
      csrf_token: 'c',
      step: {
        name: 'recovery_codes',
        nodes: [codesNode(), { type: 'button', name: 'action', value: 'done', label: { key: 'button.recovery_codes_saved', text: 'I saved the codes' } }] as never,
        messages: [],
      },
      result: null,
    };
    const next: Flow = { ...flow, step: { name: 'overview', nodes: [{ type: 'text', name: 'done', text: { key: 'text.done', text: 'Done.' } }], messages: [] } };
    const client = new FlowClient({ fetch: async () => new Response('{}') });
    client.get = vi.fn(async () => flow);
    client.submit = vi.fn(async () => next);
    client.theme = vi.fn(async () => ({}));
    const el = document.createElement('oathid-flow') as OathIDFlowElement;
    el.client = client;
    el.setAttribute('flow', 'flw_set');
    document.body.append(el);
    await vi.waitFor(() => expect(el.querySelector('button.oathid-copy')).not.toBeNull());
    el.querySelector<HTMLButtonElement>('button.oathid-copy')!.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(CODES.join('\n')));
    el.querySelector<HTMLButtonElement>('button[value="done"]')!.click();
    await vi.waitFor(() => expect(el.textContent).toContain('Done.'));
    expect(client.submit).toHaveBeenCalledWith(flow, { action: 'done' });
    for (const code of CODES) {
      expect(el.innerHTML).not.toContain(code);
    }
    expect(JSON.stringify(el.flow)).not.toContain(CODES[0]);
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });
});
