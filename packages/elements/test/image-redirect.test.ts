import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { FlowClient, type Flow, type Step } from '@oathid/flow';
import '../src/index';
import { createTranslator, renderNodes, safeImageSrc, safeLinkUrl, type OathIDFlowElement, type RenderContext } from '../src/index';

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

describe('redirect node', () => {
  it('renders a link to the provider with the name of the provider', () => {
    const link = renderStep([redirectNode()]).querySelector('a')!;
    expect(link.getAttribute('href')).toBe('https://login.example.com/t/dev/v1/flows/flw_1/connections/con_google');
    expect(link.textContent!.trim()).toBe('Continue with Google');
    expect(link.dataset.provider).toBe('google');
  });

  it('puts the provider name into a translated text', () => {
    const t = createTranslator({ lang: 'de', translations: { de: { 'button.connection': 'Weiter mit {name}' } } });
    const link = renderStep([redirectNode()], ctx({ t })).querySelector('a')!;
    expect(link.textContent!.trim()).toBe('Weiter mit Google');
  });

  it('uses the default text with the provider if the label is missing', () => {
    const link = renderStep([redirectNode({ label: undefined })]).querySelector('a')!;
    expect(link.textContent!.trim()).toBe('Continue with google');
  });

  it('shows nothing if the URL is not safe', () => {
    expect(renderStep([redirectNode({ url: 'javascript:alert(1)' })]).querySelector('a')).toBeNull();
    expect(renderStep([redirectNode({ url: 'http://evil.example.com/' })]).querySelector('a')).toBeNull();
  });

  it('is not a submit control, thus it does not change the primary button of the step', () => {
    const root = renderStep([
      redirectNode(),
      { type: 'input', name: 'identifier', input_type: 'email', required: true, label: { key: 'field.identifier', text: 'Email address' }, messages: [] },
      { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' } },
    ]);
    expect(root.querySelector('a')!.className).toContain('oathid-button-secondary');
    expect(root.querySelector('button')!.className).toContain('oathid-button-primary');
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
