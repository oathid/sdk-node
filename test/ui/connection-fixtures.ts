import { completed, passkeyEnroll, signInCode, signInIdentifier } from './flow-fixtures';
import { ACCOUNT_URL } from './servers';

/*
 * Flow objects of the upstream sign-in (Preview 3 contract, oathid/sdk-node#12): the step
 * identifier with the redirect nodes, the step messages after the return from a provider,
 * and the steps connection, profile and link_connection. The issuer of the UI tests is the
 * origin of the account app, thus the start URL of a connection has that origin.
 */

export const FLOW_ID = 'flw_signin';
export const REGISTRATION_ID = 'flw_reg';

/** The start URL of a connection: `{issuer}/v1/flows/{flow_id}/connections/{connection_id}`. */
export function startUrl(connection: string, flowId = FLOW_ID): string {
  return `${ACCOUNT_URL}/v1/flows/${flowId}/connections/${connection}`;
}

/** A redirect node for a connection, with the label `button.connection` and the name in the context. */
export function redirectNode(provider: string, name: string, connection = `con_${provider}`, flowId = FLOW_ID) {
  return {
    type: 'redirect',
    name: 'connection',
    value: connection,
    url: startUrl(connection, flowId),
    provider,
    label: { key: 'button.connection', text: `Continue with ${name}`, context: { name } },
    messages: [],
  };
}

type Message = { key: string; text: string; type: string; context?: Record<string, unknown> };

/**
 * The step identifier of a sign_in flow with two connections, after the other nodes. The
 * parameter adds the step messages, the text nodes after the button, and a node message
 * of the field `identifier`.
 */
export function identifierWithProviders(options: { messages?: Message[]; texts?: unknown[]; fieldMessages?: Message[] } = {}) {
  const identifier = signInIdentifier();
  const [field, ...rest] = identifier.step.nodes;
  return {
    ...identifier,
    step: {
      ...identifier.step,
      nodes: [
        { ...field, messages: options.fieldMessages ?? [] },
        ...rest,
        ...(options.texts ?? []),
        redirectNode('google', 'Google'),
        redirectNode('saml', 'Acme Corp', 'con_acme'),
      ],
      messages: options.messages ?? [],
    },
  };
}

/** The step identifier of a registration flow with one connection. */
export function registrationWithProviders(messages: Message[] = []) {
  return {
    id: REGISTRATION_ID,
    type: 'registration',
    mode: 'browser',
    state: 'active',
    locale: 'en',
    csrf_token: 'Y3NyZi1yZWc',
    client_id: 'cli_sample',
    step: {
      name: 'identifier',
      nodes: [
        {
          type: 'input',
          name: 'identifier',
          input_type: 'email',
          required: true,
          label: { key: 'field.identifier', text: 'Email address' },
          attributes: { autocomplete: 'email' },
          messages: [],
        },
        { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' } },
        redirectNode('github', 'GitHub', 'con_github', REGISTRATION_ID),
      ],
      messages,
    },
    result: null,
  };
}

/** The step identifier without connections: the domain routing does not use a button. */
export function identifierWithoutProviders() {
  return signInIdentifier();
}

export const connectionFailed = (name = 'Google'): Message => ({
  key: 'error.connection_failed',
  text: `The sign-in with ${name} did not complete. Try again or use a different method.`,
  type: 'error',
  context: { name },
});

export const accountExists = (name = 'Google'): Message => ({
  key: 'error.connection_account_exists',
  text: 'An account with this email address exists. Sign in with a different method.',
  type: 'error',
  context: { name },
});

export const linkHint = (name = 'Google') => ({
  type: 'text',
  name: 'connection_link_hint',
  text: { key: 'info.connection_link_hint', text: `Sign in with your other method. Then you can link ${name}.`, type: 'info', context: { name } },
});

export const connectionUnavailable = (): Message => ({
  key: 'error.connection_unavailable',
  text: 'This app cannot open the sign-in of your organization.',
  type: 'error',
});

/** The step connection of the domain routing: the text, the redirect node and the button back. */
export function connectionStep() {
  return {
    ...signInIdentifier(),
    step: {
      name: 'connection',
      nodes: [
        {
          type: 'text',
          name: 'connection_domain',
          text: { key: 'info.connection_domain', text: 'Your organization uses Acme Corp for the sign-in.', type: 'info', context: { name: 'Acme Corp' } },
        },
        redirectNode('saml', 'Acme Corp', 'con_acme'),
        { type: 'button', name: 'action', value: 'back', label: { key: 'button.change_identifier', text: 'Use a different email address' } },
      ],
      messages: [],
    },
  };
}

/**
 * The step profile: the text, one input for each missing necessary trait (with the type
 * from the identity schema), and the button submit. With `withError`, the work email has
 * the node message `error.traits_invalid`.
 */
export function profileStep(withError = false) {
  const input = (name: string, inputType: string, text: string, extra: Record<string, unknown> = {}) => ({
    type: 'input',
    name: `traits.${name}`,
    input_type: inputType,
    required: true,
    label: { key: `field.${name}`, text },
    messages: [],
    ...extra,
  });
  return {
    ...signInIdentifier(),
    step: {
      name: 'profile',
      nodes: [
        { type: 'text', name: 'profile_intro', text: { key: 'info.profile', text: 'Complete your profile to continue.', type: 'info' } },
        input('name', 'text', 'Full name'),
        input('work_email', 'email', 'Work email', {
          messages: withError ? [{ key: 'error.traits_invalid', text: 'The value is not correct.', type: 'error' }] : [],
        }),
        input('phone', 'tel', 'Phone number'),
        input('terms', 'checkbox', 'I accept the terms of use'),
        { type: 'button', name: 'action', value: 'submit', label: { key: 'button.continue', text: 'Continue' } },
      ],
      messages: [],
    },
  };
}

/** The step link_connection of the sign-in flow, after a sign-in with a different method. */
export function linkConnectionStep() {
  return {
    ...signInIdentifier(),
    step: {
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
    },
  };
}

/** The next step after the link, with the success message `success.connection_linked`. */
export function linkedNextStep() {
  const next = passkeyEnroll();
  return {
    ...next,
    step: {
      ...next.step,
      messages: [{ key: 'success.connection_linked', text: 'Google is linked.', type: 'success', context: { name: 'Google' } }],
    },
  };
}

export { completed, signInCode };
