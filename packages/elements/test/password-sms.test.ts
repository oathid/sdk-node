import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { FlowClient, type Flow, type Step } from '@oathid/flow';
import '../src/index';
import {
  DEFAULT_TEXTS,
  collectValues,
  createTranslator,
  hiddenValues,
  isUsernameField,
  renderNodes,
  type OathIDAccountElement,
  type OathIDFlowElement,
  type RenderContext,
} from '../src/index';

/* The screens of the passwords and the SMS codes (oathid/sdk-node#11, part 1). */

const PASSWORD = 'correct-horse-battery-staple';

const identifierInput = (inputType: 'email' | 'tel' | 'text', extra: Record<string, unknown> = {}) => {
  const labels = {
    email: { key: 'field.identifier', text: 'Email address' },
    tel: { key: 'field.identifier_phone', text: 'Phone number' },
    text: { key: 'field.identifier_any', text: 'Email address or phone number' },
  };
  return {
    type: 'input',
    name: 'identifier',
    input_type: inputType,
    required: true,
    label: labels[inputType],
    attributes: { autocomplete: 'username webauthn' },
    ...(inputType === 'email'
      ? {}
      : { hint: { key: 'hint.identifier_phone', text: 'Use the international format, for example +44 20 7946 0000.' } }),
    messages: [],
    ...extra,
  };
};

const methodButton = (value: string, key: string, text: string) => ({ type: 'button', name: 'method', value, label: { key, text } });

const usernameNode = (value = 'ada@example.com') => ({
  type: 'input',
  name: 'identifier',
  input_type: 'hidden',
  required: false,
  value,
  label: { key: 'field.identifier', text: 'Email address' },
  attributes: { autocomplete: 'username' },
  messages: [],
});

const passwordNodes = (messages: unknown[] = []) => [
  usernameNode(),
  {
    type: 'input',
    name: 'password',
    input_type: 'password',
    required: true,
    label: { key: 'field.password', text: 'Password' },
    attributes: { autocomplete: 'current-password' },
    messages,
  },
  { type: 'button', name: 'action', value: 'submit', label: { key: 'button.sign_in', text: 'Sign in' } },
  { type: 'button', name: 'action', value: 'back', label: { key: 'button.use_other_method', text: 'Use a different method' } },
];

const lengthContext = { min: 15, max: 128 };

const passwordCreateNodes = (messages: unknown[] = [], attributes: Record<string, string> = { autocomplete: 'new-password', minlength: '15', maxlength: '128' }) => [
  usernameNode(),
  {
    type: 'input',
    name: 'password',
    input_type: 'password',
    required: true,
    label: { key: 'field.new_password', text: 'New password' },
    hint: { key: 'hint.password_length', text: 'Use 15 to 128 characters.', context: lengthContext },
    attributes,
    messages,
  },
  { type: 'button', name: 'action', value: 'submit', label: { key: 'button.continue', text: 'Continue' } },
];

function ctx(extra: Partial<RenderContext> = {}): RenderContext {
  return { idPrefix: 't', t: createTranslator({ lang: 'en' }), busy: false, passkeySupported: true, onPasskey: () => undefined, ...extra };
}

function renderStep(name: string, nodes: unknown[], context: RenderContext = ctx()): { root: HTMLFormElement; step: Step } {
  const step = { name, nodes, messages: [] } as Step;
  const root = document.createElement('form');
  document.body.append(root);
  render(renderNodes(step, context), root);
  return { root, step };
}

const describedTexts = (root: Element, input: Element) =>
  (input.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => root.querySelector(`#${id}`)?.textContent?.trim().replace(/\s+/g, ' '));

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('the hint of an input', () => {
  it('shows the hint after the label and before the field, and links it with aria-describedby', () => {
    const { root } = renderStep('identifier', [identifierInput('tel')]);
    const field = root.querySelector('.oathid-field')!;
    expect([...field.children].map((c) => c.tagName)).toEqual(['LABEL', 'P', 'INPUT', 'UL']);
    const input = root.querySelector('input')!;
    expect(describedTexts(root, input)).toEqual(['Use the international format, for example +44 20 7946 0000.']);
  });

  it('links the hint first, then the error messages', () => {
    const error = { key: 'error.password_length', text: 'Use 15 to 128 characters.', type: 'error', context: lengthContext };
    const { root } = renderStep('password_create', passwordCreateNodes([error]));
    const input = root.querySelector<HTMLInputElement>('input[name="password"]')!;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('t-password-hint t-password-messages');
    expect(describedTexts(root, input)).toEqual(['Use 15 to 128 characters.', 'Use 15 to 128 characters.']);
  });

  it('takes the text of the hint from the translation table, with the context values', () => {
    const t = createTranslator({ lang: 'en', overrides: { 'hint.password_length': 'Between {min} and {max} characters.' } });
    const { root } = renderStep('password_create', passwordCreateNodes(), ctx({ t }));
    expect(root.querySelector('.oathid-field-hint')?.textContent).toBe('Between 15 and 128 characters.');
  });

  it('has no hint and no aria-describedby without a hint and a message', () => {
    const { root } = renderStep('identifier', [identifierInput('email')]);
    expect(root.querySelector('.oathid-field-hint')).toBeNull();
    expect(root.querySelector('input')!.hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('the identifier input', () => {
  it.each([
    ['email', 'Email address', null],
    ['tel', 'Phone number', 'ltr'],
    ['text', 'Email address or phone number', 'ltr'],
  ] as const)('uses the input type %s of the server, with its label and the autocomplete value of the server', (type, label, dir) => {
    const { root } = renderStep('identifier', [identifierInput(type)]);
    const input = root.querySelector('input')!;
    expect(input.type).toBe(type);
    expect(root.querySelector(`label[for="${input.id}"]`)?.textContent).toBe(label);
    expect(input.getAttribute('autocomplete')).toBe('username webauthn');
    expect(input.getAttribute('autocapitalize')).toBe('off');
    expect(input.getAttribute('spellcheck')).toBe('false');
    expect(input.getAttribute('dir')).toBe(dir);
  });

  it.each([
    ['error.identifier_invalid', 'email'],
    ['error.phone_invalid', 'tel'],
    ['error.identifier_any_invalid', 'text'],
    ['error.phone_country', 'tel'],
  ] as const)('shows the node error %s with the field', (key, type) => {
    const message = { key, text: DEFAULT_TEXTS[key], type: 'error' };
    const { root } = renderStep('identifier', [identifierInput(type, { messages: [message] })]);
    const input = root.querySelector('input')!;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(describedTexts(root, input).at(-1)).toBe(DEFAULT_TEXTS[key]);
  });

  it('sends the identifier with the method of each button, and the first method is the primary button', () => {
    const { root, step } = renderStep('identifier', [
      identifierInput('text'),
      methodButton('email_code', 'button.email_code', 'Email me a code'),
      methodButton('password', 'button.password', 'Sign in with a password'),
      methodButton('sms_code', 'button.sms_code', 'Text me a code'),
    ]);
    root.querySelector('input')!.value = '+44 20 7946 0000';
    const buttons = [...root.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent!.trim())).toEqual(['Email me a code', 'Sign in with a password', 'Text me a code']);
    expect(buttons.map((b) => b.classList.contains('oathid-button-primary'))).toEqual([true, false, false]);
    expect(collectValues(step, root, buttons[1])).toEqual({ identifier: '+44 20 7946 0000', method: 'password' });
    expect(collectValues(step, root, buttons[2])).toEqual({ identifier: '+44 20 7946 0000', method: 'sms_code' });
  });

  it('shows the password button of the registration', () => {
    const { root } = renderStep('identifier', [
      identifierInput('email', { attributes: { autocomplete: 'email' } }),
      methodButton('password', 'button.password_register', 'Register with a password'),
    ]);
    expect(root.querySelector('button')!.textContent!.trim()).toBe('Register with a password');
    expect(root.querySelector('input')!.getAttribute('autocomplete')).toBe('email');
  });
});

describe('the password step', () => {
  it('shows the identifier as a read-only username field before the password field', () => {
    const { root } = renderStep('password', passwordNodes());
    const inputs = [...root.querySelectorAll('input')];
    expect(inputs.map((i) => i.name)).toEqual(['identifier', 'password']);
    const [username, password] = inputs as [HTMLInputElement, HTMLInputElement];
    expect(username.type).toBe('text');
    expect(username.readOnly).toBe(true);
    expect(username.required).toBe(false);
    expect(username.value).toBe('ada@example.com');
    expect(username.getAttribute('autocomplete')).toBe('username');
    expect(username.getAttribute('dir')).toBe('ltr');
    expect(root.querySelector(`label[for="${username.id}"]`)?.textContent).toBe('Email address');
    expect(password.type).toBe('password');
    expect(password.getAttribute('autocomplete')).toBe('current-password');
    expect(password.getAttribute('spellcheck')).toBe('false');
    expect(root.querySelector(`label[for="${password.id}"]`)?.textContent).toBe('Password');
  });

  it('keeps a hidden input for an identifier without a value or without the autocomplete value username', () => {
    expect(isUsernameField(usernameNode() as never)).toBe(true);
    expect(isUsernameField(usernameNode('') as never)).toBe(false);
    expect(isUsernameField({ ...usernameNode(), attributes: {} } as never)).toBe(false);
    expect(isUsernameField({ ...usernameNode(), input_type: 'text' } as never)).toBe(false);
    const { root } = renderStep('password', [usernameNode(''), ...passwordNodes().slice(1)]);
    expect(root.querySelector('input[name="identifier"]')!.getAttribute('type')).toBe('hidden');
  });

  it('keeps the identifier hidden in a step without a password field', () => {
    const code = { type: 'input', name: 'code', input_type: 'code', required: true, label: { key: 'field.code', text: 'Code' }, messages: [] };
    const { root, step } = renderStep('code', [usernameNode(), code]);
    expect(root.querySelector('input[name="identifier"]')!.getAttribute('type')).toBe('hidden');
    expect(hiddenValues(step)).toEqual({ identifier: 'ada@example.com' });
  });

  it('sends the password with the submit, and only the identifier and the action with "Use a different method"', () => {
    const { root, step } = renderStep('password', passwordNodes());
    root.querySelector<HTMLInputElement>('input[name="password"]')!.value = PASSWORD;
    const [signIn, back] = [...root.querySelectorAll<HTMLButtonElement>('button[type="submit"]')];
    expect(signIn!.textContent!.trim()).toBe('Sign in');
    expect(signIn!.className).toContain('oathid-button-primary');
    expect(back!.textContent!.trim()).toBe('Use a different method');
    expect(collectValues(step, root, signIn)).toEqual({ identifier: 'ada@example.com', password: PASSWORD, action: 'submit' });
    expect(collectValues(step, root, back)).toEqual({ identifier: 'ada@example.com', action: 'back' });
    expect(hiddenValues(step)).toEqual({ identifier: 'ada@example.com' });
  });

  it('never puts a value of the server into a password field', () => {
    const nodes = passwordNodes();
    (nodes[1] as Record<string, unknown>).value = 'from-the-server';
    const { root } = renderStep('password', nodes);
    expect(root.querySelector<HTMLInputElement>('input[name="password"]')!.value).toBe('');
  });

  it('gives the password field current-password or new-password if the server sends no autocomplete value', () => {
    const nodes = passwordNodes();
    (nodes[1] as Record<string, unknown>).attributes = {};
    expect(renderStep('password', nodes).root.querySelector('input[name="password"]')!.getAttribute('autocomplete')).toBe('current-password');
    const created = renderStep('password_create', passwordCreateNodes([], {})).root;
    expect(created.querySelector('input[name="password"]')!.getAttribute('autocomplete')).toBe('new-password');
  });
});

describe('the control that shows the password', () => {
  it('is a button with one label and aria-pressed, after the field', () => {
    const onReveal = vi.fn();
    const { root } = renderStep('password', passwordNodes(), ctx({ onReveal }));
    const show = root.querySelector<HTMLButtonElement>('button.oathid-reveal')!;
    expect(show.type).toBe('button');
    expect(show.textContent!.trim()).toBe('Show the password');
    expect(show.getAttribute('aria-pressed')).toBe('false');
    expect(show.getAttribute('aria-controls')).toBe('t-password');
    expect(show.previousElementSibling).toBe(root.querySelector('input[name="password"]'));
    show.click();
    expect(onReveal).toHaveBeenCalledWith('t-password');
  });

  it('shows the value as text when the field is in the revealed set, and keeps the label', () => {
    const { root } = renderStep('password', passwordNodes(), ctx({ onReveal: () => undefined, revealed: new Set(['t-password']) }));
    expect(root.querySelector<HTMLInputElement>('input[name="password"]')!.type).toBe('text');
    const show = root.querySelector('button.oathid-reveal')!;
    expect(show.getAttribute('aria-pressed')).toBe('true');
    expect(show.textContent!.trim()).toBe('Show the password');
  });

  it('is absent without a reveal function, and is not a submit button', () => {
    const { root } = renderStep('password', passwordNodes());
    expect(root.querySelector('button.oathid-reveal')).toBeNull();
    const shown = renderStep('password', passwordNodes(), ctx({ onReveal: () => undefined })).root;
    expect(shown.querySelector('button[type="submit"]')!.textContent!.trim()).toBe('Sign in');
  });
});

describe('the password_create step', () => {
  it('has the new password field with the length attributes and the hint', () => {
    const { root } = renderStep('password_create', passwordCreateNodes(), ctx({ onReveal: () => undefined }));
    const input = root.querySelector<HTMLInputElement>('input[name="password"]')!;
    expect(root.querySelector(`label[for="${input.id}"]`)?.textContent).toBe('New password');
    expect(input.getAttribute('autocomplete')).toBe('new-password');
    expect(input.getAttribute('minlength')).toBe('15');
    expect(input.getAttribute('maxlength')).toBe('128');
    expect(root.querySelector('.oathid-field-hint')?.textContent).toBe('Use 15 to 128 characters.');
    expect(root.querySelector('button.oathid-reveal')).not.toBeNull();
    expect(root.querySelector('input[name="identifier"]')!.getAttribute('readonly')).toBe('');
  });

  it.each(['error.password_length', 'error.password_breached', 'error.password_identifier'])('shows the node error %s', (key) => {
    const message = { key, text: DEFAULT_TEXTS[key]!, type: 'error', ...(key === 'error.password_length' ? { context: lengthContext } : {}) };
    const t = createTranslator({ lang: 'en' });
    const { root } = renderStep('password_create', passwordCreateNodes([message]));
    expect(root.querySelector('#t-password-messages')!.textContent!.trim()).toBe(t(message));
  });

  it('puts the context values into the length error of the translation table', () => {
    const t = createTranslator({ lang: 'en' });
    expect(t({ key: 'error.password_length', context: lengthContext } as never)).toBe('Use 15 to 128 characters.');
    expect(t('error.password_length', lengthContext)).toBe('Use 15 to 128 characters.');
  });

  it('makes "Not now" and "Cancel" secondary buttons that do not send the password', () => {
    const nodes = [
      ...passwordCreateNodes(),
      { type: 'button', name: 'action', value: 'skip', label: { key: 'button.skip', text: 'Not now' } },
      { type: 'button', name: 'action', value: 'cancel', label: { key: 'button.cancel', text: 'Cancel' } },
    ];
    const { root, step } = renderStep('password_create', nodes);
    root.querySelector<HTMLInputElement>('input[name="password"]')!.value = PASSWORD;
    const [, skip, cancel] = [...root.querySelectorAll<HTMLButtonElement>('button[type="submit"]')];
    expect(collectValues(step, root, skip)).toEqual({ identifier: 'ada@example.com', action: 'skip' });
    expect(collectValues(step, root, cancel)).toEqual({ identifier: 'ada@example.com', action: 'cancel' });
  });
});

/* The components with a fake client. */

const signInFlow = (step: unknown, extra: Partial<Flow> = {}): Flow =>
  ({
    id: 'flw_pw',
    type: 'sign_in',
    state: 'active',
    csrf_token: 'c',
    client_id: 'cli_sample',
    return_to: 'https://app.example.com/back',
    step,
    result: null,
    ...extra,
  }) as Flow;

const passwordStep = (messages: unknown[] = []) => ({ name: 'password', nodes: passwordNodes(), messages });
const codeStep = {
  name: 'code',
  nodes: [
    { type: 'text', name: 'code_sent', text: { key: 'info.code_sent', text: 'We sent a code to +44 •••••••• 00.', type: 'info', context: { address: '+44 •••••••• 00' } } },
    { type: 'input', name: 'code', input_type: 'code', required: true, label: { key: 'field.code', text: 'Code' }, attributes: { autocomplete: 'one-time-code' }, messages: [] },
    { type: 'button', name: 'action', value: 'resend', label: { key: 'button.resend', text: 'Send a new code' } },
  ],
  messages: [],
};

function fakeClient(first: Flow, next: Flow[] = []) {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.get = vi.fn(async () => first);
  client.theme = vi.fn(async () => ({}));
  const queue = [...next];
  client.submit = vi.fn(async () => queue.shift() ?? first) as unknown as FlowClient['submit'];
  return client;
}

async function mount(tag: string, client: FlowClient, attrs: Record<string, string> = {}) {
  const el = document.createElement(tag) as OathIDFlowElement;
  el.client = client;
  for (const [k, v] of Object.entries({ flow: 'flw_pw', ...attrs })) {
    el.setAttribute(k, v);
  }
  document.body.append(el);
  await vi.waitFor(() => expect(el.querySelector('form')).not.toBeNull());
  await el.updateComplete;
  return el;
}

describe('<oathid-sign-in> with a password', () => {
  it('shows and hides the password, and hides it again at the next step', async () => {
    const el = await mount('oathid-sign-in', fakeClient(signInFlow(passwordStep()), [signInFlow(codeStep)]));
    const show = () => el.querySelector<HTMLButtonElement>('button.oathid-reveal')!;
    const field = () => el.querySelector<HTMLInputElement>('input[name="password"]')!;
    show().click();
    await el.updateComplete;
    expect(field().type).toBe('text');
    expect(show().getAttribute('aria-pressed')).toBe('true');
    show().click();
    await el.updateComplete;
    expect(field().type).toBe('password');
    show().click();
    await el.updateComplete;
    expect(field().type).toBe('text');
    field().value = PASSWORD;
    el.querySelector<HTMLButtonElement>('button[value="submit"]')!.click();
    await vi.waitFor(() => expect(el.querySelector('input[name="code"]')).not.toBeNull());
    /* The code field is a new field: it does not keep the password. */
    expect(el.querySelector<HTMLInputElement>('input[name="code"]')!.value).toBe('');
    expect(el.querySelector('input[type="text"][name="password"]')).toBeNull();
  });

  it('shows "Forgot your password?" with the client and the return URL of the flow, in place of the general recovery link', async () => {
    const el = await mount('oathid-sign-in', fakeClient(signInFlow(passwordStep())), { 'recovery-href': '/recovery' });
    const link = el.querySelector<HTMLAnchorElement>('a[data-action="forgot_password"]')!;
    expect(link.textContent).toBe('Forgot your password?');
    const href = new URL(link.href);
    expect(href.pathname).toBe('/recovery');
    expect(href.searchParams.get('client_id')).toBe('cli_sample');
    expect(href.searchParams.get('return_to')).toBe('https://app.example.com/back');
    expect(el.querySelector('a[data-action="recovery"]')).toBeNull();
  });

  it('shows "Forgot your password?" also in a step_up flow, and no link without recovery-href', async () => {
    const stepUp = await mount('oathid-step-up', fakeClient(signInFlow(passwordStep(), { type: 'step_up' })), { 'recovery-href': '/recovery' });
    expect(stepUp.querySelector('a[data-action="forgot_password"]')).not.toBeNull();
    document.body.replaceChildren();
    const plain = await mount('oathid-sign-in', fakeClient(signInFlow(passwordStep())));
    expect(plain.querySelector('a[data-action="forgot_password"]')).toBeNull();
  });

  it('shows the step messages of an incorrect password and of a hook failure as alerts', async () => {
    for (const key of ['error.password_invalid', 'error.sign_in_unavailable']) {
      const el = await mount('oathid-sign-in', fakeClient(signInFlow(passwordStep([{ key, text: DEFAULT_TEXTS[key], type: 'error' }]))));
      expect(el.querySelector('[role="alert"]')?.textContent).toBe(DEFAULT_TEXTS[key]);
      document.body.replaceChildren();
    }
  });

  it('hides a shown password before the submit, also when the step stays the same', async () => {
    const invalid = signInFlow(passwordStep([{ key: 'error.password_invalid', text: 'x', type: 'error' }]));
    const client = fakeClient(signInFlow(passwordStep()), [invalid]);
    const types: string[] = [];
    client.submit = vi.fn(async () => {
      types.push(el.querySelector<HTMLInputElement>('input[name="password"]')!.type);
      return invalid;
    }) as unknown as FlowClient['submit'];
    const el = await mount('oathid-sign-in', client);
    el.querySelector<HTMLButtonElement>('button.oathid-reveal')!.click();
    await el.updateComplete;
    expect(el.querySelector<HTMLInputElement>('input[name="password"]')!.type).toBe('text');
    el.querySelector<HTMLInputElement>('input[name="password"]')!.value = PASSWORD;
    el.querySelector<HTMLButtonElement>('button[value="submit"]')!.click();
    await vi.waitFor(() => expect(el.querySelector('[role="alert"]')).not.toBeNull());
    expect(types).toEqual(['password']);
    expect(el.querySelector<HTMLInputElement>('input[name="password"]')!.type).toBe('password');
    expect(el.querySelector('button.oathid-reveal')!.getAttribute('aria-pressed')).toBe('false');
    expect(client.submit).toHaveBeenCalledWith(expect.anything(), { identifier: 'ada@example.com', password: PASSWORD, action: 'submit' });
  });

  it('clears an incorrect password after the error of the same step', async () => {
    const invalid = signInFlow(passwordStep([{ key: 'error.password_invalid', text: 'x', type: 'error' }]));
    const el = await mount('oathid-sign-in', fakeClient(signInFlow(passwordStep()), [invalid]));
    el.querySelector<HTMLInputElement>('input[name="password"]')!.value = PASSWORD;
    el.querySelector<HTMLButtonElement>('button[value="submit"]')!.click();
    await vi.waitFor(() => expect(el.querySelector('[role="alert"]')).not.toBeNull());
    await el.updateComplete;
    expect(el.querySelector<HTMLInputElement>('input[name="password"]')!.value).toBe('');
    /* The username field keeps its value. */
    expect(el.querySelector<HTMLInputElement>('input[name="identifier"]')!.value).toBe('ada@example.com');
  });

  it('hides and clears a shown password after the error of the same step, also without the submit of the form', async () => {
    const invalid = signInFlow(passwordStep([{ key: 'error.password_invalid', text: 'x', type: 'error' }]));
    const el = await mount('oathid-sign-in', fakeClient(signInFlow(passwordStep()), [invalid]));
    el.querySelector<HTMLButtonElement>('button.oathid-reveal')!.click();
    await el.updateComplete;
    const field = el.querySelector<HTMLInputElement>('input[name="password"]')!;
    expect(field.type).toBe('text');
    field.value = PASSWORD;
    await el.submitValues({ password: PASSWORD, action: 'submit' });
    await el.updateComplete;
    expect(el.querySelector<HTMLInputElement>('input[name="password"]')!.type).toBe('password');
    expect(el.querySelector<HTMLInputElement>('input[name="password"]')!.value).toBe('');
  });

  it('writes no password to the console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m));
    const el = await mount('oathid-sign-in', fakeClient(signInFlow(passwordStep()), [signInFlow(passwordStep([{ key: 'error.password_invalid', text: 'x', type: 'error' }]))]));
    el.querySelector<HTMLInputElement>('input[name="password"]')!.value = PASSWORD;
    el.querySelector<HTMLButtonElement>('button[value="submit"]')!.click();
    await vi.waitFor(() => expect(el.querySelector('[role="alert"]')).not.toBeNull());
    const written = spies.flatMap((spy) => spy.mock.calls.flat().map((arg) => String(arg)));
    expect(written.filter((text) => text.includes(PASSWORD))).toEqual([]);
  });
});

describe('the code step of an SMS', () => {
  it('shows the masked phone number and a code field with one-time-code', async () => {
    const el = await mount('oathid-sign-in', fakeClient(signInFlow(codeStep)));
    expect(el.querySelector('.oathid-text')?.textContent).toBe('We sent a code to +44 •••••••• 00.');
    const code = el.querySelector<HTMLInputElement>('input[name="code"]')!;
    expect(code.getAttribute('autocomplete')).toBe('one-time-code');
    expect(code.getAttribute('inputmode')).toBe('numeric');
  });
});

describe('<oathid-account>: the group password', () => {
  const credential = {
    type: 'text',
    name: 'credential.crd_pw',
    group: 'password',
    text: { key: 'info.credential', text: 'Password, added on 1 Dec 2026', context: { name: 'Password', created_at: '1 Dec 2026' } },
  };
  const settings = (nodes: unknown[], messages: unknown[] = []): Flow =>
    ({
      id: 'flw_set',
      type: 'settings',
      state: 'active',
      csrf_token: 'c',
      client_id: 'cli_sample',
      step: { name: 'settings', nodes: [...nodes, { type: 'button', name: 'action', value: 'done', label: { key: 'button.done', text: 'Done' } }], messages },
      result: null,
    }) as Flow;

  async function mountAccount(flow: Flow) {
    const client = fakeClient(flow);
    client.listSessions = vi.fn(async () => ({ data: [], next_cursor: null })) as never;
    client.listDevices = vi.fn(async () => ({ data: [], next_cursor: null })) as never;
    return (await mount('oathid-account', client, { flow: 'flw_set' })) as OathIDAccountElement;
  }

  it('shows the password with "Change the password" and "Remove" under the heading "Password"', async () => {
    const el = await mountAccount(
      settings([
        credential,
        { type: 'button', name: 'remove_credential', value: 'crd_pw', group: 'password', label: { key: 'button.remove', text: 'Remove' } },
        { type: 'button', name: 'action', value: 'change_password', group: 'password', label: { key: 'button.password_change', text: 'Change the password' } },
      ]),
    );
    const section = el.querySelector('[data-section="group:password"]')!;
    expect(section.querySelector('h2')?.textContent).toBe('Password');
    expect(section.querySelector('.oathid-text')?.textContent).toBe('Password, added on 1 Dec 2026');
    const buttons = [...section.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent!.trim())).toEqual(['Remove', 'Change the password']);
    expect(buttons[0]!.dataset.secondary).toBe('true');
    expect(buttons[1]!.className).toContain('oathid-button-primary');
  });

  it('shows "Set a password" without a password, and the success message after a new password', async () => {
    const el = await mountAccount(
      settings(
        [{ type: 'button', name: 'action', value: 'set_password', group: 'password', label: { key: 'button.password_set', text: 'Set a password' } }],
        [{ key: 'success.password_saved', text: 'The password is saved.', type: 'success' }],
      ),
    );
    expect(el.querySelector('[data-section="group:password"] button')?.textContent?.trim()).toBe('Set a password');
    expect(el.querySelector('[role="status"].oathid-message-success')?.textContent).toBe('The password is saved.');
  });
});
