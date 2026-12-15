import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlowClient, type Flow, type Message, type Step, type TextNode } from '@oathid/flow';
import '../src/index';
import { type OathIDAccountElement } from '../src/index';
import { withCredentialDates } from '../src/credential-dates';

/* The linked accounts of the account page (oathid/sdk-node#13): the group `connection` of the step `settings`. */

const LINKED_AT = '2026-12-05T12:00:00Z';
const START_URL = 'https://login.example.com/v1/flows/flw_set/connections/con_github';

const credentialText = (id: string, name: string, createdAt: string, group = 'connection'): TextNode => ({
  type: 'text',
  name: `credential.${id}`,
  group,
  text: {
    key: 'info.credential',
    text: `${name}, added on ${createdAt}`,
    type: 'info',
    context: { credential_id: id, type: group, name, created_at: createdAt, last_used_at: null },
  },
});

const removeButton = (id: string, group = 'connection') => ({
  type: 'button',
  name: 'remove_credential',
  value: id,
  group,
  label: { key: 'button.remove', text: 'Remove' },
});

const linkNode = (id: string, name: string, provider: string, url = START_URL) => ({
  type: 'redirect',
  name: 'link_connection',
  value: id,
  group: 'connection',
  url,
  provider,
  label: { key: 'button.connection_link', text: `Link ${name}`, context: { name } },
});

/* The step `settings`: the passkeys, the linked accounts (Google is linked, GitHub is not) and "Done". */
function settingsStep(messages: Message[] = [], connection = true): Step {
  return {
    name: 'settings',
    nodes: [
      credentialText('crd_pk', 'MacBook', '2026-12-01T12:00:00Z', 'passkey'),
      removeButton('crd_pk', 'passkey'),
      ...(connection ? [credentialText('crd_google', 'Google', LINKED_AT), removeButton('crd_google'), linkNode('con_github', 'GitHub', 'github')] : []),
      { type: 'button', name: 'action', value: 'done', label: { key: 'button.done', text: 'Done' } },
    ],
    messages,
  } as Step;
}

const settingsFlow = (step: Step, extra: Partial<Flow> = {}): Flow =>
  ({ id: 'flw_set', type: 'settings', state: 'active', csrf_token: 'c', client_id: 'cli_sample', locale: 'en', step, result: null, ...extra }) as Flow;

const LINKED: Message = { key: 'success.connection_linked', text: 'GitHub is linked.', type: 'success', context: { name: 'GitHub' } };
const LINKED_OTHER: Message = {
  key: 'error.connection_linked_other',
  text: 'This GitHub account belongs to a different account.',
  type: 'error',
  context: { name: 'GitHub' },
};

function fakeClient(first: Flow, next: Flow[] = []) {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.get = vi.fn(async () => first);
  client.theme = vi.fn(async () => ({}));
  client.listSessions = vi.fn(async () => ({ data: [], next_cursor: null })) as never;
  client.listDevices = vi.fn(async () => ({ data: [], next_cursor: null })) as never;
  const queue = [...next];
  client.submit = vi.fn(async () => queue.shift() ?? first) as unknown as FlowClient['submit'];
  return client;
}

async function mountAccount(client: FlowClient): Promise<OathIDAccountElement> {
  const el = document.createElement('oathid-account') as OathIDAccountElement;
  el.client = client;
  el.setAttribute('flow', 'flw_set');
  document.body.append(el);
  await vi.waitFor(() => expect(el.querySelector('form')).not.toBeNull());
  await el.updateComplete;
  return el;
}

const section = (el: Element) => el.querySelector<HTMLElement>('[data-section="group:connection"]');

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('withCredentialDates', () => {
  const format = (iso: string) => `date(${iso})`;

  it('puts the formatted date into the context, and the default text with its placeholders into the label', () => {
    const step = withCredentialDates(settingsStep(), format);
    const text = (step.nodes[2] as TextNode).text!;
    expect(text.text).toBe('{name}, added on {created_at}');
    expect(text.context).toMatchObject({ name: 'Google', created_at: `date(${LINKED_AT})`, credential_id: 'crd_google' });
    expect(text.key).toBe('info.credential');
    expect(text.type).toBe('info');
  });

  it('changes the text of each credential, also of the other groups', () => {
    const step = withCredentialDates(settingsStep(), format);
    expect((step.nodes[0] as TextNode).text!.context!.created_at).toBe('date(2026-12-01T12:00:00Z)');
  });

  it('keeps a value that is not an RFC 3339 time, a different key and a node without a context', () => {
    const original = settingsStep();
    original.nodes = [
      credentialText('crd_a', 'A', '1 Dec 2026'),
      credentialText('crd_b', 'B', '2026-12-01'),
      { type: 'text', name: 'other', text: { key: 'info.consent', text: 'X', context: { created_at: LINKED_AT } } },
      { type: 'text', name: 'plain', text: { key: 'info.credential', text: 'No context' } },
    ];
    expect(withCredentialDates(original, format)).toBe(original);
  });

  it('accepts a time with fractions of a second and an offset, but not lowercase letters', () => {
    for (const time of ['2026-12-05T12:00:00.123456Z', '2026-12-05T13:00:00+01:00', '2026-12-05T12:00Z']) {
      const step = withCredentialDates({ name: 'settings', nodes: [credentialText('crd_x', 'X', time)] }, format);
      expect((step.nodes[0] as TextNode).text!.context!.created_at, time).toBe(`date(${time})`);
    }
    /* Some engines do not parse a time with lowercase letters. */
    const lower: Step = { name: 'settings', nodes: [credentialText('crd_x', 'X', '2026-12-05t12:00z')] };
    expect(withCredentialDates(lower, format)).toBe(lower);
  });

  it('keeps a text of the server that is not the English default text, for example a translation', () => {
    const node = credentialText('crd_x', 'Google', LINKED_AT);
    node.text = { ...node.text!, text: `Google, hinzugefügt am ${LINKED_AT}` };
    const step: Step = { name: 'settings', nodes: [node] };
    expect(withCredentialDates(step, format)).toBe(step);
  });
});

describe('<oathid-account>: the linked accounts', () => {
  it('shows one section with a heading, each linked account with "Remove", and "Link {name}" for the other connections', async () => {
    const el = await mountAccount(fakeClient(settingsFlow(settingsStep())));
    const linked = section(el)!;
    expect(linked.tagName).toBe('SECTION');
    expect(linked.querySelector('h2')?.textContent?.trim()).toBe('Linked accounts');
    expect(linked.getAttribute('aria-labelledby')).toBe(linked.querySelector('h2')?.id);
    const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(LINKED_AT));
    expect(linked.querySelector('.oathid-text')?.textContent).toBe(`Google, added on ${day}`);
    const remove = linked.querySelector<HTMLButtonElement>('button[name="remove_credential"]')!;
    expect(remove.textContent?.trim()).toBe('Remove');
    expect(remove.value).toBe('crd_google');
    expect(remove.dataset.secondary).toBe('true');
    const link = linked.querySelector<HTMLAnchorElement>('a.oathid-redirect')!;
    expect(link.textContent?.trim()).toBe('Link GitHub');
    expect(link.href).toBe(START_URL);
    expect(link.dataset.connection).toBe('con_github');
    expect(link.dataset.provider).toBe('github');
    /* The section of the linked accounts comes in the order of the groups, before the sessions. */
    const sections = Array.from(el.querySelectorAll<HTMLElement>('[data-section]')).map((s) => s.dataset.section);
    expect(sections.indexOf('group:connection')).toBeGreaterThan(sections.indexOf('group:passkey'));
    expect(sections.indexOf('group:connection')).toBeLessThan(sections.indexOf('sessions'));
  });

  it('formats the date of a credential for the locale of the flow', async () => {
    const el = await mountAccount(fakeClient(settingsFlow(settingsStep(), { locale: 'de' })));
    const day = new Intl.DateTimeFormat('de', { dateStyle: 'medium' }).format(new Date(LINKED_AT));
    expect(section(el)!.querySelector('.oathid-text')?.textContent).toBe(`Google, added on ${day}`);
    expect(section(el)!.textContent).not.toContain('T12:00');
  });

  it('after the return from the provider, shows "{name} is linked." in the section, and moves the focus to its heading', async () => {
    const el = await mountAccount(fakeClient(settingsFlow(settingsStep([LINKED]))));
    const linked = section(el)!;
    await vi.waitFor(() => expect(document.activeElement).toBe(linked.querySelector('h2')));
    const status = linked.querySelector('[role="status"]');
    expect(status?.textContent).toBe('GitHub is linked.');
    expect(el.querySelectorAll('[role="status"].oathid-message-success')).toHaveLength(1);
  });

  it('shows error.connection_linked_other as an alert in the section, and moves the focus to its heading', async () => {
    const el = await mountAccount(fakeClient(settingsFlow(settingsStep([LINKED_OTHER]))));
    const linked = section(el)!;
    await vi.waitFor(() => expect(document.activeElement).toBe(linked.querySelector('h2')));
    expect(linked.querySelector('[role="alert"]')?.textContent).toBe('This GitHub account belongs to a different account.');
    expect(el.querySelectorAll('[role="alert"]')).toHaveLength(1);
  });

  it('keeps a message of a different action at the top, with the focus on the h1', async () => {
    const removed: Message = { key: 'success.credential_removed', text: 'The credential is removed.', type: 'success' };
    const el = await mountAccount(fakeClient(settingsFlow(settingsStep([removed]))));
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('h1')));
    expect(section(el)!.querySelector('[role="status"]')).toBeNull();
    expect(el.querySelector('.oathid-messages [role="status"]')?.textContent).toBe('The credential is removed.');
  });

  it('keeps the message at the top if the step has no group connection', async () => {
    const el = await mountAccount(fakeClient(settingsFlow(settingsStep([LINKED], false))));
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('h1')));
    expect(section(el)).toBeNull();
    expect(el.querySelector('[role="status"].oathid-message-success')?.textContent).toBe('GitHub is linked.');
  });

  it('removes a linked account: the submit sends only the credential, and the section shows the result', async () => {
    const after = settingsStep([{ key: 'success.credential_removed', text: 'The credential is removed.', type: 'success' }]);
    after.nodes = after.nodes.filter((n) => !('value' in n && n.value === 'crd_google') && n.name !== 'credential.crd_google');
    const client = fakeClient(settingsFlow(settingsStep()), [settingsFlow(after)]);
    const el = await mountAccount(client);
    section(el)!.querySelector<HTMLButtonElement>('button[name="remove_credential"]')!.click();
    await vi.waitFor(() => expect(section(el)!.querySelector('[role="status"]')?.textContent).toBe('The credential is removed.'));
    expect((client.submit as ReturnType<typeof vi.fn>).mock.calls[0]![1]).toEqual({ remove_credential: 'crd_google' });
    expect(section(el)!.textContent).not.toContain('Google, added on');
    await vi.waitFor(() => expect(document.activeElement).toBe(section(el)!.querySelector('h2')));
  });

  it('shows error.last_method as an alert in the section after the removal of the last sign-in method', async () => {
    const lastMethod: Message = { key: 'error.last_method', text: 'You cannot remove your last sign-in method.', type: 'error' };
    const client = fakeClient(settingsFlow(settingsStep()), [settingsFlow(settingsStep([lastMethod]))]);
    const el = await mountAccount(client);
    section(el)!.querySelector<HTMLButtonElement>('button[name="remove_credential"]')!.click();
    await vi.waitFor(() => expect(section(el)!.querySelector('[role="alert"]')?.textContent).toBe('You cannot remove your last sign-in method.'));
    expect(section(el)!.textContent).toContain('Google, added on');
  });
});
