import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { FlowClient, type Flow, type Step } from '@oathid/flow';
import '../src/index';
import {
  CONNECTION_STEP,
  collectValues,
  connectionAutoOpenUrl,
  createTranslator,
  renderNodes,
  renderStepMessages,
  type OathIDFlowElement,
  type RenderContext,
} from '../src/index';

/*
 * The upstream sign-in on the sign-in screen (oathid/sdk-node#12):
 * - the group of the redirect nodes
 * - the rule for the automatic open of the step `connection`
 * - the step messages after the return from a provider
 * - the steps `profile` and `link_connection`.
 */

const START = 'https://login.example.com/t/dev/v1/flows/flw_1/connections/con_acme';

const redirect = (provider: string, name: string, extra: Record<string, unknown> = {}) => ({
  type: 'redirect',
  name: 'connection',
  value: `con_${provider}`,
  url: `https://login.example.com/t/dev/v1/flows/flw_1/connections/con_${provider}`,
  provider,
  label: { key: 'button.connection', text: `Continue with ${name}`, context: { name } },
  messages: [],
  ...extra,
});

const identifierNodes = () => [
  { type: 'input', name: 'identifier', input_type: 'email', required: true, label: { key: 'field.identifier', text: 'Email address' }, messages: [] },
  { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' } },
];

/* The step `connection` of the domain routing: a text, the redirect node and the button back. */
const connectionStep = (nodes: unknown[] = [redirect('acme', 'Acme Corp', { url: START })]): Step =>
  ({
    name: 'connection',
    nodes: [
      { type: 'text', name: 'connection_domain', text: { key: 'info.connection_domain', text: 'Your organization uses Acme Corp for the sign-in.', type: 'info', context: { name: 'Acme Corp' } } },
      ...nodes,
      { type: 'button', name: 'action', value: 'back', label: { key: 'button.change_identifier', text: 'Use a different email address' } },
    ],
    messages: [],
  }) as Step;

/* The step `profile`: the text, one input for each missing trait, and the button submit. */
const profileStep = (errors = false): Step =>
  ({
    name: 'profile',
    nodes: [
      { type: 'text', name: 'profile_intro', text: { key: 'info.profile', text: 'Complete your profile to continue.', type: 'info' } },
      { type: 'input', name: 'traits.name', input_type: 'text', required: true, label: { key: 'field.name', text: 'Full name' }, messages: [] },
      {
        type: 'input',
        name: 'traits.work_email',
        input_type: 'email',
        required: true,
        label: { key: 'field.work_email', text: 'Work email' },
        messages: errors ? [{ key: 'error.traits_invalid', text: 'The value is not correct.', type: 'error' }] : [],
      },
      { type: 'input', name: 'traits.phone', input_type: 'tel', required: true, label: { key: 'field.phone', text: 'Phone' }, messages: [] },
      { type: 'input', name: 'traits.age', input_type: 'text', required: true, label: { key: 'field.age', text: 'Age' }, attributes: { inputmode: 'numeric' }, messages: [] },
      { type: 'input', name: 'traits.newsletter', input_type: 'checkbox', required: true, label: { key: 'field.newsletter', text: 'Newsletter' }, messages: [] },
      { type: 'button', name: 'action', value: 'submit', label: { key: 'button.continue', text: 'Continue' } },
    ],
    messages: [],
  }) as Step;

/* The step `link_connection` of the sign-in flow. */
const linkStep = (): Step =>
  ({
    name: 'link_connection',
    nodes: [
      {
        type: 'text',
        name: 'link_connection',
        text: {
          key: 'info.connection_link',
          text: 'Link the Google account ada@example.com to your account? Then you can sign in with Google.',
          type: 'info',
          context: { name: 'Google', account: 'ada@example.com' },
        },
      },
      { type: 'button', name: 'action', value: 'link', label: { key: 'button.connection_link', text: 'Link Google', context: { name: 'Google' } } },
      { type: 'button', name: 'action', value: 'skip', label: { key: 'button.skip', text: 'Not now' } },
    ],
    messages: [],
  }) as Step;

const flow = (step: Step | null, extra: Partial<Flow> = {}): Flow => ({
  id: 'flw_1',
  type: 'sign_in',
  mode: 'browser',
  state: 'active',
  csrf_token: 'c',
  client_id: 'cli_sample',
  step,
  result: null,
  ...extra,
});

function ctx(extra: Partial<RenderContext> = {}): RenderContext {
  return { idPrefix: 't', t: createTranslator({ lang: 'en' }), busy: false, passkeySupported: false, onPasskey: () => undefined, ...extra };
}

function renderStep(step: Step, context: RenderContext = ctx()): HTMLFormElement {
  const form = document.createElement('form');
  document.body.append(form);
  render(renderNodes(step, context), form);
  return form;
}

function fakeClient(get: () => Promise<Flow>, submit?: (f: Flow, v: Record<string, unknown>) => Promise<Flow>) {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.get = vi.fn(get);
  client.theme = vi.fn(async () => ({}));
  if (submit) {
    client.submit = vi.fn(submit) as unknown as FlowClient['submit'];
  }
  return client;
}

/* Add a sign-in screen to the page. `location.assign` is a spy, thus the test sees each automatic open. */
async function mount(client: FlowClient, attrs: Record<string, string> = {}) {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, href: 'http://localhost/sign-in?flow=flw_1', assign });
  const el = document.createElement('oathid-sign-in') as OathIDFlowElement;
  el.client = client;
  for (const [name, value] of Object.entries({ flow: 'flw_1', ...attrs })) {
    el.setAttribute(name, value);
  }
  document.body.append(el);
  await vi.waitFor(() => expect(el.querySelector('form')).not.toBeNull());
  return { el, assign };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('the rule for the automatic open of the step connection', () => {
  const routed = flow(connectionStep());

  it('opens the start URL in the response of the submit of the step identifier', () => {
    expect(CONNECTION_STEP).toBe('connection');
    expect(connectionAutoOpenUrl('identifier', routed)).toBe(START);
  });

  it('does not open the URL when the flow loads at the step connection, or after a different step', () => {
    expect(connectionAutoOpenUrl(undefined, routed)).toBeUndefined();
    expect(connectionAutoOpenUrl('connection', routed)).toBeUndefined();
    expect(connectionAutoOpenUrl('password', routed)).toBeUndefined();
  });

  it('does not open a URL for a different step, a flow that is not active, or a native flow', () => {
    expect(connectionAutoOpenUrl('identifier', flow({ name: 'identifier', nodes: [redirect('acme', 'Acme Corp')], messages: [] }))).toBeUndefined();
    expect(connectionAutoOpenUrl('identifier', flow(connectionStep(), { state: 'completed' }))).toBeUndefined();
    expect(connectionAutoOpenUrl('identifier', flow(connectionStep(), { mode: 'native' }))).toBeUndefined();
    expect(connectionAutoOpenUrl('identifier', flow(null))).toBeUndefined();
    expect(connectionAutoOpenUrl('identifier', null)).toBeUndefined();
  });

  it('opens only one safe URL', () => {
    expect(connectionAutoOpenUrl('identifier', flow(connectionStep([])))).toBeUndefined();
    expect(connectionAutoOpenUrl('identifier', flow(connectionStep([redirect('acme', 'Acme'), redirect('other', 'Other')])))).toBeUndefined();
    expect(connectionAutoOpenUrl('identifier', flow(connectionStep([redirect('acme', 'Acme', { url: 'javascript:alert(1)' })])))).toBeUndefined();
    expect(connectionAutoOpenUrl('identifier', flow(connectionStep([redirect('acme', 'Acme', { url: 'http://login.example.com/x' })])))).toBeUndefined();
    expect(connectionAutoOpenUrl('identifier', flow(connectionStep([redirect('acme', 'Acme', { url: 'http://localhost:8000/x' })])))).toBe(
      'http://localhost:8000/x',
    );
  });
});

describe('the group of the redirect nodes', () => {
  it('shows the redirect nodes of the step identifier as one group, with the provider name in each link', () => {
    const form = renderStep({ name: 'identifier', nodes: [...identifierNodes(), redirect('google', 'Google'), redirect('saml', 'Acme Corp')], messages: [] } as Step);
    const groups = form.querySelectorAll('[role="group"].oathid-providers');
    expect(groups).toHaveLength(1);
    const links = Array.from(groups[0]!.querySelectorAll('a'));
    expect(links.map((a) => a.textContent!.trim())).toEqual(['Continue with Google', 'Continue with Acme Corp']);
    expect(groups[0]!.getAttribute('data-primary')).toBe('false');
    /* The group comes after the button, as in the step. The submit of the email stays the primary action. */
    expect(form.querySelector('button')!.compareDocumentPosition(groups[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(form.querySelector('button')!.className).toContain('oathid-button-primary');
  });

  it('keeps the position of each node around the group', () => {
    const form = renderStep({
      name: 'identifier',
      nodes: [identifierNodes()[0], redirect('google', 'Google'), redirect('github', 'GitHub'), identifierNodes()[1]],
      messages: [],
    } as Step);
    const order = Array.from(form.children).map((child) => child.className.split(' ')[0]);
    expect(order).toEqual(['oathid-field', 'oathid-providers', 'oathid-button']);
  });

  it('shows no group if no link has a safe URL', () => {
    const form = renderStep({ name: 'identifier', nodes: [...identifierNodes(), redirect('google', 'Google', { url: 'javascript:alert(1)' })], messages: [] } as Step);
    expect(form.querySelector('.oathid-providers')).toBeNull();
  });

  it('keeps the links secondary in a form of one group, if the full step has a primary action', () => {
    const step = {
      name: 'identifier',
      nodes: [...identifierNodes().map((n) => ({ ...n, group: 'default' })), { ...redirect('google', 'Google'), group: 'connection' }],
      messages: [],
    } as Step;
    const form = renderStep({ ...step, nodes: step.nodes.filter((n) => n.group === 'connection') }, ctx({ stepNodes: step.nodes }));
    expect(form.querySelector('.oathid-providers')!.getAttribute('data-primary')).toBe('false');
  });

  it('makes the link the primary action of the step connection', () => {
    const form = renderStep(connectionStep());
    expect(form.querySelector('.oathid-text')!.textContent).toBe('Your organization uses Acme Corp for the sign-in.');
    const group = form.querySelector('[role="group"].oathid-providers')!;
    expect(group.getAttribute('data-primary')).toBe('true');
    expect(group.querySelector('a')!.getAttribute('href')).toBe(START);
    expect(group.querySelector('a')!.textContent!.trim()).toBe('Continue with Acme Corp');
    const back = form.querySelector<HTMLButtonElement>('button[value="back"]')!;
    expect(back.textContent!.trim()).toBe('Use a different email address');
    expect(back.dataset.secondary).toBe('true');
    expect(collectValues(connectionStep(), form, back)).toEqual({ action: 'back' });
  });
});

describe('the step messages after the return from a provider', () => {
  it('shows each message of the contract as an alert with the name of the connection', () => {
    const t = createTranslator({ lang: 'en' });
    const container = document.createElement('div');
    document.body.append(container);
    render(
      renderStepMessages(
        /* Messages without the English text of the server: the UI uses DEFAULT_TEXTS. */
        [
          { key: 'error.connection_failed', type: 'error', context: { name: 'Google' } },
          { key: 'error.connection_account_exists', type: 'error', context: { name: 'Google' } },
          { key: 'error.connection_unavailable', type: 'error' },
        ] as never,
        t,
      ),
      container,
    );
    const alerts = Array.from(container.querySelectorAll('[role="alert"]')).map((p) => p.textContent);
    expect(alerts).toEqual([
      'The sign-in with Google did not complete. Try again or use a different method.',
      'An account with this email address exists. Sign in with a different method.',
      'This app cannot open the sign-in of your organization.',
    ]);
  });

  it('loads the flow after the return, shows the message in an alert, and moves the focus to the heading', async () => {
    const returned = flow({
      name: 'identifier',
      nodes: [
        ...identifierNodes(),
        { type: 'text', name: 'connection_link_hint', text: { key: 'info.connection_link_hint', text: 'Sign in with your other method. Then you can link Google.', type: 'info', context: { name: 'Google' } } },
        redirect('google', 'Google'),
      ],
      messages: [{ key: 'error.connection_account_exists', text: 'An account with this email address exists. Sign in with a different method.', type: 'error', context: { name: 'Google' } }],
    } as Step);
    const { el, assign } = await mount(fakeClient(async () => returned));
    expect(el.querySelector('[role="alert"]')!.textContent).toBe('An account with this email address exists. Sign in with a different method.');
    expect(el.querySelector('.oathid-text')!.textContent).toBe('Sign in with your other method. Then you can link Google.');
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('h1')));
    expect(assign).not.toHaveBeenCalled();
  });

  it('shows the node message error.connection_unavailable at the identifier field', async () => {
    const nodes = identifierNodes();
    (nodes[0] as { messages: unknown[] }).messages = [{ key: 'error.connection_unavailable', text: 'This app cannot open the sign-in of your organization.', type: 'error' }];
    const { el } = await mount(fakeClient(async () => flow({ name: 'identifier', nodes, messages: [] } as Step)));
    const input = el.querySelector<HTMLInputElement>('input[name="identifier"]')!;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector(`#${input.getAttribute('aria-describedby')}`)!.textContent).toContain('This app cannot open the sign-in of your organization.');
  });
});

describe('the automatic open in the component', () => {
  const identifier = () => flow({ name: 'identifier', nodes: identifierNodes(), messages: [] } as Step);

  it('opens the start URL when the submit of the step identifier gives the step connection', async () => {
    const { el, assign } = await mount(fakeClient(async () => identifier(), async () => flow(connectionStep())));
    el.querySelector<HTMLInputElement>('input[name="identifier"]')!.value = 'ada@acme.example';
    el.querySelector<HTMLButtonElement>('button[name="method"]')!.click();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith(START));
    expect(assign).toHaveBeenCalledTimes(1);
    /* The link stays on the screen, thus the person can select it if the browser does not open the URL. */
    await vi.waitFor(() => expect(el.querySelector(`a[href="${START}"]`)).not.toBeNull());
  });

  it('shows the step connection and waits for a click when the flow loads at that step', async () => {
    const { el, assign } = await mount(fakeClient(async () => flow(connectionStep())));
    expect(el.querySelector(`a[href="${START}"]`)!.textContent!.trim()).toBe('Continue with Acme Corp');
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('h1')));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(assign).not.toHaveBeenCalled();
  });

  it('does not open the URL after the button back of the step connection', async () => {
    const submit = vi.fn(async () => flow(connectionStep()));
    const { el, assign } = await mount(fakeClient(async () => flow(connectionStep()), submit));
    el.querySelector<HTMLButtonElement>('button[value="back"]')!.click();
    await vi.waitFor(() => expect(submit).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(assign).not.toHaveBeenCalled();
  });

  it('does not open the URL with no-redirect', async () => {
    const submit = vi.fn(async () => flow(connectionStep()));
    const { el, assign } = await mount(fakeClient(async () => identifier(), submit), { 'no-redirect': '' });
    el.querySelector<HTMLInputElement>('input[name="identifier"]')!.value = 'ada@acme.example';
    el.querySelector<HTMLButtonElement>('button[name="method"]')!.click();
    await vi.waitFor(() => expect(el.querySelector(`a[href="${START}"]`)).not.toBeNull());
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('the recovery link', () => {
  it('is not on the steps after the sign-in: profile and link_connection', async () => {
    for (const step of [profileStep(), linkStep()]) {
      const { el } = await mount(fakeClient(async () => flow(step)), { 'recovery-href': '/recovery' });
      expect(el.querySelector('[data-action="recovery"]'), step.name).toBeNull();
      el.remove();
    }
  });

  it('is on the step connection, before the sign-in', async () => {
    const { el } = await mount(fakeClient(async () => flow(connectionStep())), { 'recovery-href': '/recovery' });
    expect(el.querySelector('[data-action="recovery"]')).not.toBeNull();
  });
});

describe('the step profile', () => {
  it('shows one input for each missing trait with the type and the label of the server', () => {
    const form = renderStep(profileStep());
    expect(form.querySelector('.oathid-text')!.textContent).toBe('Complete your profile to continue.');
    const inputs = Array.from(form.querySelectorAll('input')).map((input) => [input.name, input.type, form.querySelector(`label[for="${input.id}"]`)!.textContent]);
    expect(inputs).toEqual([
      ['traits.name', 'text', 'Full name'],
      ['traits.work_email', 'email', 'Work email'],
      ['traits.phone', 'tel', 'Phone'],
      ['traits.age', 'text', 'Age'],
      ['traits.newsletter', 'checkbox', 'Newsletter'],
    ]);
    expect(form.querySelector<HTMLInputElement>('input[name="traits.age"]')!.getAttribute('inputmode')).toBe('numeric');
    expect(Array.from(form.querySelectorAll('input')).every((input) => input.required)).toBe(true);
    const buttons = form.querySelectorAll('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.textContent!.trim()).toBe('Continue');
    expect(buttons[0]!.className).toContain('oathid-button-primary');
  });

  it('uses the key field.<name> with the text of the server for a translation', () => {
    const t = createTranslator({ lang: 'de', translations: { de: { 'field.work_email': 'Geschäftliche E-Mail' } } });
    const form = renderStep(profileStep(), ctx({ t }));
    const input = form.querySelector<HTMLInputElement>('input[name="traits.work_email"]')!;
    expect(form.querySelector(`label[for="${input.id}"]`)!.textContent).toBe('Geschäftliche E-Mail');
    const name = form.querySelector<HTMLInputElement>('input[name="traits.name"]')!;
    expect(form.querySelector(`label[for="${name.id}"]`)!.textContent).toBe('Full name');
  });

  it('sends the values of the traits with the button, and a checkbox as a boolean', () => {
    const step = profileStep();
    const form = renderStep(step);
    const set = (name: string, value: string) => (form.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.value = value);
    set('traits.name', 'Ada Lovelace');
    set('traits.work_email', 'ada@example.com');
    set('traits.phone', '+442079460000');
    set('traits.age', '36');
    form.querySelector<HTMLInputElement>('input[name="traits.newsletter"]')!.checked = true;
    expect(collectValues(step, form, form.querySelector('button'))).toEqual({
      'traits.name': 'Ada Lovelace',
      'traits.work_email': 'ada@example.com',
      'traits.phone': '+442079460000',
      'traits.age': '36',
      'traits.newsletter': true,
      action: 'submit',
    });
  });

  it('shows the node message error.traits_invalid and moves the focus to the field', async () => {
    const { el } = await mount(fakeClient(async () => flow(profileStep()), async () => flow(profileStep(true))));
    el.querySelector<HTMLButtonElement>('button[value="submit"]')!.click();
    const input = () => el.querySelector<HTMLInputElement>('input[name="traits.work_email"]')!;
    await vi.waitFor(() => expect(input().getAttribute('aria-invalid')).toBe('true'));
    expect(el.querySelector(`#${input().getAttribute('aria-describedby')}`)!.textContent).toContain('The value is not correct.');
    await vi.waitFor(() => expect(document.activeElement).toBe(input()));
  });
});

describe('the step link_connection', () => {
  it('shows the text with the name and the account, the link button and the button skip', () => {
    const form = renderStep(linkStep());
    expect(form.querySelector('.oathid-text')!.textContent).toBe('Link the Google account ada@example.com to your account? Then you can sign in with Google.');
    const [link, skip] = Array.from(form.querySelectorAll('button'));
    expect(link!.textContent!.trim()).toBe('Link Google');
    expect(link!.className).toContain('oathid-button-primary');
    expect(skip!.textContent!.trim()).toBe('Not now');
    expect(skip!.dataset.secondary).toBe('true');
    expect(collectValues(linkStep(), form, link)).toEqual({ action: 'link' });
    expect(collectValues(linkStep(), form, skip)).toEqual({ action: 'skip' });
  });

  it('puts the name and the account into a translated text', () => {
    const t = createTranslator({
      lang: 'de',
      translations: { de: { 'info.connection_link': '{name}-Konto {account} verknüpfen?', 'button.connection_link': '{name} verknüpfen' } },
    });
    const form = renderStep(linkStep(), ctx({ t }));
    expect(form.querySelector('.oathid-text')!.textContent).toBe('Google-Konto ada@example.com verknüpfen?');
    expect(form.querySelector('button')!.textContent!.trim()).toBe('Google verknüpfen');
  });

  it('shows the success message of the next step as a status', async () => {
    const next = flow({
      name: 'passkey_enroll',
      nodes: [{ type: 'button', name: 'action', value: 'skip', label: { key: 'button.skip', text: 'Not now' } }],
      messages: [{ key: 'success.connection_linked', text: 'Google is linked.', type: 'success', context: { name: 'Google' } }],
    } as Step);
    const { el } = await mount(fakeClient(async () => flow(linkStep()), async () => next));
    el.querySelector<HTMLButtonElement>('button[value="link"]')!.click();
    await vi.waitFor(() => expect(el.querySelector('.oathid-message-success')?.textContent).toBe('Google is linked.'));
    expect(el.querySelector('.oathid-message-success')!.getAttribute('role')).toBe('status');
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('h1')));
  });
});
