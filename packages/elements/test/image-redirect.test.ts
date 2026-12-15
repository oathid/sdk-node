import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { FlowClient, type Flow, type Step } from '@oathid/flow';
import '../src/index';
import {
  collectValues,
  createTranslator,
  DEFAULT_TEXTS,
  renderNodes,
  safeImageSrc,
  safeLinkUrl,
  type OathIDFlowElement,
  type RenderContext,
} from '../src/index';

/* A 1x1 PNG image. */
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const imageNode = (extra: Record<string, unknown> = {}) => ({
  type: 'image',
  name: 'totp_qr',
  src: PNG,
  width: 200,
  height: 200,
  label: { key: 'image.totp_qr', text: 'QR code for your authenticator app' },
  value: 'JBSWY3DPEHPK3PXP',
  value_label: { key: 'label.totp_secret', text: 'Setup key' },
  messages: [],
  ...extra,
});

const redirectNode = (extra: Record<string, unknown> = {}) => ({
  type: 'redirect',
  name: 'connection',
  value: 'con_google',
  url: 'https://login.example.com/t/dev/v1/flows/flw_1/connections/con_google',
  provider: 'google',
  label: { key: 'button.connection', text: 'Continue with Google', context: { name: 'Google' } },
  messages: [],
  ...extra,
});

function ctx(extra: Partial<RenderContext> = {}): RenderContext {
  return {
    idPrefix: 't',
    t: createTranslator({ lang: 'en' }),
    busy: false,
    passkeySupported: false,
    onPasskey: () => undefined,
    ...extra,
  };
}

function renderStep(nodes: unknown[], context: RenderContext = ctx()): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  render(renderNodes({ name: 's', nodes, messages: [] } as Step, context), container);
  return container;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('safe sources and links', () => {
  it('accepts base64 data URLs of images and https URLs', () => {
    expect(safeImageSrc(PNG)).toBe(PNG);
    expect(safeImageSrc('data:image/svg+xml;base64,PHN2Zy8+')).toBe('data:image/svg+xml;base64,PHN2Zy8+');
    expect(safeImageSrc('https://cdn.example.com/qr.png')).toBe('https://cdn.example.com/qr.png');
    expect(safeImageSrc('http://localhost:8000/qr.png')).toBe('http://localhost:8000/qr.png');
  });

  it('refuses other schemes, other data types and http on a public host', () => {
    expect(safeImageSrc('javascript:alert(1)')).toBeUndefined();
    expect(safeImageSrc('data:text/html;base64,PGgxPg==')).toBeUndefined();
    expect(safeImageSrc('data:image/svg+xml,<svg onload="x"/>')).toBeUndefined();
    expect(safeImageSrc('http://cdn.example.com/qr.png')).toBeUndefined();
    expect(safeImageSrc('/relative.png')).toBeUndefined();
    expect(safeImageSrc(42)).toBeUndefined();
    expect(safeLinkUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeLinkUrl('ftp://example.com/')).toBeUndefined();
    expect(safeLinkUrl('https://login.example.com/x')).toBe('https://login.example.com/x');
    expect(safeLinkUrl('http://[::1]:8000/x')).toBe('http://[::1]:8000/x');
    expect(safeLinkUrl('http://[::2]:8000/x')).toBeUndefined();
  });
});

describe('image node', () => {
  it('renders the image with the text alternative of the label', () => {
    const root = renderStep([imageNode()]);
    const img = root.querySelector('img')!;
    expect(img.getAttribute('src')).toBe(PNG);
    expect(img.getAttribute('alt')).toBe('QR code for your authenticator app');
    expect(img.getAttribute('width')).toBe('200');
    expect(img.getAttribute('height')).toBe('200');
  });

  it('shows the value as text that a translation does not change, with its label', () => {
    const root = renderStep([imageNode()]);
    const code = root.querySelector('code')!;
    expect(code.textContent).toBe('JBSWY3DPEHPK3PXP');
    expect(code.getAttribute('translate')).toBe('no');
    expect(code.previousElementSibling!.textContent).toBe('Setup key');
    expect(code.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('uses the translation of the label key, and the default label of the value', () => {
    const t = createTranslator({ lang: 'fr', translations: { fr: { 'image.totp_qr': 'Code QR' } } });
    const root = renderStep([imageNode({ value_label: undefined })], ctx({ t }));
    expect(root.querySelector('img')!.getAttribute('alt')).toBe('Code QR');
    expect(root.querySelector('.oathid-image-value span')!.textContent).toBe('If you cannot scan the image, type this key');
  });

  it('gives a text alternative from the key of the node name if the label is missing', () => {
    const root = renderStep([imageNode({ label: undefined })]);
    expect(root.querySelector('img')!.getAttribute('alt')).toBe('QR code with the key for the authenticator app');
  });

  it('gives a default text alternative, not a key, for an unknown node name without a label', () => {
    const root = renderStep([imageNode({ name: 'device_qr', label: undefined })]);
    expect(root.querySelector('img')!.getAttribute('alt')).toBe('Image from the server');
  });

  it('copies the value with the copy button', () => {
    const onCopy = vi.fn();
    const root = renderStep([imageNode()], ctx({ onCopy }));
    const button = root.querySelector<HTMLButtonElement>('button.oathid-copy')!;
    expect(button.type).toBe('button');
    expect(button.textContent!.trim()).toBe('Copy');
    button.click();
    expect(onCopy).toHaveBeenCalledWith('JBSWY3DPEHPK3PXP');
  });

  it('shows no copy button without a copy handler, and no value block without a value', () => {
    expect(renderStep([imageNode()]).querySelector('button')).toBeNull();
    expect(renderStep([imageNode({ value: undefined })], ctx({ onCopy: () => undefined })).querySelector('figcaption')).toBeNull();
  });

  it('shows the text alternative and no image if the source is not safe', () => {
    const root = renderStep([imageNode({ src: 'javascript:alert(1)' })]);
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('figure')!.textContent).toContain('QR code for your authenticator app');
  });

  it('ignores a size that is not a positive number', () => {
    const img = renderStep([imageNode({ width: -1, height: 'x' })]).querySelector('img')!;
    expect(img.hasAttribute('width')).toBe(false);
    expect(img.hasAttribute('height')).toBe(false);
  });
});

/* The provider values of the contract, with a connection name for each. */
const PROVIDERS: Array<[string, string]> = [
  ['google', 'Google'],
  ['apple', 'Apple'],
  ['microsoft', 'Microsoft'],
  ['facebook', 'Facebook'],
  ['github', 'GitHub'],
  ['oidc', 'Acme ID'],
  ['oauth2', 'Example OAuth'],
  ['saml', 'Acme Corp'],
];

const identifierInput = {
  type: 'input',
  name: 'identifier',
  input_type: 'email',
  required: true,
  label: { key: 'field.identifier', text: 'Email address' },
  messages: [],
};
const emailCodeButton = { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' } };

describe('redirect node', () => {
  it('renders a link to the start URL with the name of the connection', () => {
    const link = renderStep([redirectNode()]).querySelector('a')!;
    expect(link.getAttribute('href')).toBe('https://login.example.com/t/dev/v1/flows/flw_1/connections/con_google');
    expect(link.textContent!.trim()).toBe('Continue with Google');
    expect(link.dataset.provider).toBe('google');
    expect(link.dataset.connection).toBe('con_google');
  });

  it('opens the URL in the same window', () => {
    const link = renderStep([redirectNode()]).querySelector('a')!;
    expect(link.hasAttribute('target')).toBe(false);
    expect(link.hasAttribute('download')).toBe(false);
  });

  it.each(PROVIDERS)('renders the provider %s with the name of its connection', (provider, name) => {
    const node = redirectNode({
      value: `con_${provider}`,
      provider,
      label: { key: 'button.connection', text: `Continue with ${name}`, context: { name } },
    });
    const link = renderStep([node]).querySelector('a')!;
    expect(link.textContent!.trim()).toBe(`Continue with ${name}`);
    expect(link.dataset.provider).toBe(provider);
    expect(link.dataset.connection).toBe(`con_${provider}`);
  });

  it('renders a provider that it does not know, with no icon and with the label', () => {
    const node = redirectNode({ provider: 'linkedin', label: { key: 'button.connection', text: 'Continue with LinkedIn', context: { name: 'LinkedIn' } } });
    const link = renderStep([node]).querySelector('a')!;
    expect(link.textContent!.trim()).toBe('Continue with LinkedIn');
    expect(link.dataset.provider).toBe('linkedin');
    expect(link.querySelector('img, svg')).toBeNull();
  });

  it('puts the name of the connection into a translated text', () => {
    const t = createTranslator({ lang: 'de', translations: { de: { 'button.connection': 'Weiter mit {name}' } } });
    const link = renderStep([redirectNode()], ctx({ t })).querySelector('a')!;
    expect(link.textContent!.trim()).toBe('Weiter mit Google');
  });

  it('has the English default text of the key button.connection, and not the key of release 0.3.0', () => {
    expect(DEFAULT_TEXTS['button.connection']).toBe('Continue with {name}');
    expect(DEFAULT_TEXTS['button.redirect']).toBeUndefined();
    const link = renderStep([redirectNode({ label: { key: 'button.connection', context: { name: 'Acme Corp' } } })]).querySelector('a')!;
    expect(link.textContent!.trim()).toBe('Continue with Acme Corp');
  });

  it('uses the name of a provider preset if the label is missing', () => {
    for (const [provider, name] of PROVIDERS.slice(0, 5)) {
      const link = renderStep([redirectNode({ provider, label: undefined })]).querySelector('a')!;
      expect(link.textContent!.trim(), provider).toBe(`Continue with ${name}`);
    }
  });

  it('puts the name of a preset into a translation if the label has no name', () => {
    const t = createTranslator({ lang: 'de', translations: { de: { 'button.connection': 'Weiter mit {name}' } } });
    const label = { key: 'button.connection', text: 'Continue with Google' };
    const link = renderStep([redirectNode({ label })], ctx({ t })).querySelector('a')!;
    expect(link.textContent!.trim()).toBe('Weiter mit Google');
  });

  it('shows the server text, and not a placeholder, if the label has no name and the provider is not a preset', () => {
    const t = createTranslator({ lang: 'de', translations: { de: { 'button.connection': 'Weiter mit {name}' } } });
    const label = { key: 'button.connection', text: 'Continue with Acme Corp' };
    const link = renderStep([redirectNode({ provider: 'saml', label })], ctx({ t })).querySelector('a')!;
    expect(link.textContent!.trim()).toBe('Continue with Acme Corp');
    const noText = renderStep([redirectNode({ provider: 'saml', label: { key: 'button.connection' } })], ctx({ t })).querySelector('a')!;
    expect(noText.textContent!.trim()).toBe('Continue with single sign-on');
  });

  it('uses a default text if the label is missing and the provider is not a preset', () => {
    for (const provider of ['oidc', 'oauth2', 'saml', 'linkedin', 'constructor', '']) {
      const link = renderStep([redirectNode({ provider, label: undefined })]).querySelector('a')!;
      expect(link.textContent!.trim(), provider).toBe('Continue with single sign-on');
    }
  });

  it('accepts an https URL, and an http URL on localhost, 127.0.0.1 and [::1] only', () => {
    const accepted = [
      'https://login.example.com/v1/flows/flw_1/connections/con_1',
      'http://localhost:8000/v1/flows/flw_1/connections/con_1',
      'http://127.0.0.1:8000/v1/flows/flw_1/connections/con_1',
      'http://[::1]:8000/v1/flows/flw_1/connections/con_1',
    ];
    for (const url of accepted) {
      expect(renderStep([redirectNode({ url })]).querySelector('a')?.getAttribute('href'), url).toBe(url);
    }
  });

  it('shows no link if the URL is not safe', () => {
    const refused = [
      'javascript:alert(1)',
      'data:text/html;base64,PGgxPg==',
      'http://evil.example.com/v1/flows/flw_1/connections/con_1',
      'http://localhost.evil.example.com/x',
      'http://127.0.0.2/x',
      'ftp://login.example.com/x',
      '//login.example.com/x',
      '/v1/flows/flw_1/connections/con_1',
      '',
      42,
      undefined,
    ];
    for (const url of refused) {
      const root = renderStep([redirectNode({ url })]);
      expect(root.querySelector('a'), String(url)).toBeNull();
      expect(root.textContent!.trim(), String(url)).toBe('');
    }
  });

  it('is not a submit control, thus it does not change the primary button of the step', () => {
    const root = renderStep([redirectNode(), identifierInput, emailCodeButton]);
    expect(root.querySelector('a')!.className).toContain('oathid-button-secondary');
    expect(root.querySelector('button')!.className).toContain('oathid-button-primary');
  });

  it('is not a value of the submit', () => {
    const step = { name: 'identifier', nodes: [identifierInput, emailCodeButton, redirectNode(), redirectNode({ value: 'con_saml', provider: 'saml' })], messages: [] } as Step;
    const form = document.createElement('form');
    document.body.append(form);
    render(renderNodes(step, ctx()), form);
    form.querySelector<HTMLInputElement>('input[name="identifier"]')!.value = 'ada@example.com';
    const submitter = form.querySelector<HTMLButtonElement>('button[name="method"]')!;
    expect(collectValues(step, form, submitter)).toEqual({ identifier: 'ada@example.com', method: 'email_code' });
  });
});

describe('the flow component', () => {
  it('copies the value of an image node and announces it in the live region', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...globalThis.navigator, clipboard: { writeText } });
    const flow: Flow = {
      id: 'flw_1',
      type: 'sign_in',
      state: 'active',
      csrf_token: 'c',
      step: { name: 'totp_enroll', nodes: [imageNode() as never], messages: [] },
      result: null,
    };
    const client = new FlowClient({ fetch: async () => new Response('{}') });
    client.get = vi.fn(async () => flow);
    client.theme = vi.fn(async () => ({}));
    const el = document.createElement('oathid-flow') as OathIDFlowElement;
    el.client = client;
    el.setAttribute('flow', 'flw_1');
    document.body.append(el);
    await vi.waitFor(() => expect(el.querySelector('button.oathid-copy')).not.toBeNull());
    el.querySelector<HTMLButtonElement>('button.oathid-copy')!.click();
    await vi.waitFor(() => expect(el.querySelector('[role="status"]')!.textContent).toBe('The text is copied.'));
    expect(writeText).toHaveBeenCalledWith('JBSWY3DPEHPK3PXP');
    vi.unstubAllGlobals();
  });

  it('shows an error if the browser does not copy the text', async () => {
    vi.stubGlobal('navigator', { ...globalThis.navigator, clipboard: { writeText: async () => Promise.reject(new Error('denied')) } });
    const flow: Flow = {
      id: 'flw_1',
      type: 'sign_in',
      state: 'active',
      step: { name: 'totp_enroll', nodes: [imageNode() as never], messages: [] },
      result: null,
    };
    const client = new FlowClient({ fetch: async () => new Response('{}') });
    client.get = vi.fn(async () => flow);
    client.theme = vi.fn(async () => ({}));
    const el = document.createElement('oathid-flow') as OathIDFlowElement;
    el.client = client;
    el.setAttribute('flow', 'flw_1');
    document.body.append(el);
    await vi.waitFor(() => expect(el.querySelector('button.oathid-copy')).not.toBeNull());
    el.querySelector<HTMLButtonElement>('button.oathid-copy')!.click();
    await vi.waitFor(() => expect(el.querySelector('[role="alert"]')!.textContent).toContain('did not copy'));
    vi.unstubAllGlobals();
  });
});
