import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'lit';
import type { Step } from '@oathid/flow';
import { collectValues, createTranslator, isScopeText, renderNodes, type RenderContext, type Translate } from '../src/index';

/* The consent step of a third-party client (Flow API, Preview 2). The server texts are different from the files. */
const STANDARD_SCOPES = ['openid', 'profile', 'email', 'phone', 'offline_access'] as const;

const scopeNode = (scope: string, text = `SERVER TEXT ${scope}`, key = `scope.${scope}`, context?: Record<string, unknown>) => ({
  type: 'text',
  name: `scope.${scope}`,
  text: { key, text, type: 'info', ...(context ? { context } : {}) },
  messages: [],
});

function consentStep(scopes: unknown[]): Step {
  return {
    name: 'consent',
    nodes: [
      {
        type: 'text',
        name: 'consent_request',
        text: {
          key: 'info.consent_request',
          text: 'Acme Notes wants access to your account.',
          type: 'info',
          context: { client_name: 'Acme Notes', client_id: 'cli_acme' },
        },
        messages: [],
      },
      ...scopes,
      { type: 'input', name: 'csrf_hint', input_type: 'hidden', value: 'x1' },
      { type: 'button', name: 'action', value: 'accept', label: { key: 'button.accept', text: 'Allow' }, messages: [] },
      { type: 'button', name: 'action', value: 'deny', label: { key: 'button.deny', text: 'Deny' }, messages: [] },
    ],
    messages: [],
  } as Step;
}

/* A translation file for a test language. It has a text for each standard scope and the template of the request. */
const FILE: Record<string, string> = {
  'info.consent_request': '{client_name} veut un accès à votre compte.',
  'scope.openid': 'FILE openid',
  'scope.profile': 'FILE profile',
  'scope.email': 'FILE email',
  'scope.phone': 'FILE phone',
  'scope.offline_access': 'FILE offline_access',
};

function ctx(t: Translate): RenderContext {
  return { idPrefix: 't', t, busy: false, passkeySupported: false, onPasskey: () => undefined };
}

function renderStep(step: Step, t: Translate): HTMLFormElement {
  const form = document.createElement('form');
  document.body.append(form);
  render(renderNodes(step, ctx(t)), form);
  return form;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('consent step', () => {
  it('shows the text of the translation file for each standard scope, not the server text', () => {
    const t = createTranslator({ lang: 'fr', translations: { fr: FILE } });
    const form = renderStep(consentStep(STANDARD_SCOPES.map((s) => scopeNode(s))), t);
    const items = [...form.querySelectorAll('ul.oathid-scopes > li')];
    expect(items.map((li) => li.textContent?.trim())).toEqual(STANDARD_SCOPES.map((s) => `FILE ${s}`));
    expect(form.textContent).not.toContain('SERVER TEXT');
    expect(items.map((li) => li.getAttribute('data-scope'))).toEqual([...STANDARD_SCOPES]);
  });

  it('puts the client name into the translated template through context', () => {
    const t = createTranslator({ lang: 'fr', translations: { fr: FILE } });
    const form = renderStep(consentStep([scopeNode('openid')]), t);
    expect(form.querySelector('p.oathid-text')?.textContent?.trim()).toBe('Acme Notes veut un accès à votre compte.');
  });

  it('has an English default for each standard scope and for the request', () => {
    const t = createTranslator({ lang: 'en' });
    expect(STANDARD_SCOPES.map((s) => t(`scope.${s}`))).toEqual([
      'Your account ID',
      'Your name and profile',
      'Your email address',
      'Your phone number',
      'Access when you do not use the app',
    ]);
    expect(t('info.consent_request', { client_name: 'Acme Notes' })).toBe('Acme Notes wants access to your account.');
  });

  it('shows the server text for a scope of a tenant that has no key in the files', () => {
    const t = createTranslator({ lang: 'fr', translations: { fr: FILE } });
    const form = renderStep(
      consentStep([
        scopeNode('openid'),
        scopeNode('payments:read', 'Access to payments:read', 'scope.custom', { scope: 'payments:read' }),
        scopeNode('ledger', 'Read the ledger', 'scope.ledger'),
      ]),
      t,
    );
    const items = [...form.querySelectorAll('ul.oathid-scopes > li')].map((li) => li.textContent?.trim());
    expect(items).toEqual(['FILE openid', 'Access to payments:read', 'Read the ledger']);
  });

  it('shows all scopes in one list, and the other texts as paragraphs', () => {
    const t = createTranslator({ lang: 'en' });
    const form = renderStep(consentStep(STANDARD_SCOPES.map((s) => scopeNode(s))), t);
    expect(form.querySelectorAll('ul.oathid-scopes')).toHaveLength(1);
    expect(form.querySelectorAll('p.oathid-text')).toHaveLength(1);
    expect(isScopeText({ type: 'text', name: 'consent_request', text: { key: 'info.consent_request', text: '' } })).toBe(false);
    expect(isScopeText({ type: 'text', name: 'scope.email', text: { key: 'scope.email', text: '' } })).toBe(true);
    expect(isScopeText({ type: 'text', name: 'notice', text: { key: 'scope.change_notice', text: '' } })).toBe(false);
    expect(isScopeText({ type: 'button', name: 'scope.x', value: 'x' })).toBe(false);
  });

  it('makes Allow the primary button and the first submit button, and Deny a secondary action', () => {
    const t = createTranslator({ lang: 'en' });
    const form = renderStep(consentStep([scopeNode('openid')]), t);
    const buttons = [...form.querySelectorAll<HTMLButtonElement>('button[type="submit"]')];
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(['Allow', 'Deny']);
    expect(buttons[0]!.classList.contains('oathid-button-primary')).toBe(true);
    expect(buttons[0]!.dataset.secondary).toBe('false');
    expect(buttons[1]!.classList.contains('oathid-button-secondary')).toBe(true);
    expect(buttons[1]!.dataset.secondary).toBe('true');
  });

  it('sends only the deny value and the hidden inputs for Deny', () => {
    const t = createTranslator({ lang: 'en' });
    const step = consentStep([scopeNode('openid')]);
    const form = renderStep(step, t);
    const [accept, deny] = [...form.querySelectorAll<HTMLButtonElement>('button[type="submit"]')];
    expect(collectValues(step, form, deny)).toEqual({ csrf_hint: 'x1', action: 'deny' });
    expect(collectValues(step, form, accept)).toEqual({ csrf_hint: 'x1', action: 'accept' });
  });
});
