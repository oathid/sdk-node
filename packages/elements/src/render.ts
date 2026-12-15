import { html, nothing, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { keyed } from 'lit/directives/keyed.js';
import {
  passkeyCeremony,
  type ButtonNode,
  type FlowNode,
  type ImageNode,
  type InputNode,
  type Message,
  type PasskeyNode,
  type RedirectNode,
  type Step,
  type TextNode,
  type UnknownNode,
} from '@oathid/flow';
import { DEFAULT_TEXTS, type Translate } from './i18n';

/** The data that the renderer needs from the component. */
export interface RenderContext {
  /** A prefix for element IDs. It must be unique on the page. */
  idPrefix: string;
  t: Translate;
  /** True while a submit is in progress. */
  busy: boolean;
  /** True if the browser has WebAuthn. */
  passkeySupported: boolean;
  /** Start the modal ceremony of a passkey node. */
  onPasskey: (node: PasskeyNode) => void;
  /** Copy a text to the clipboard, for example the TOTP secret of an image node. */
  onCopy?: (text: string) => void;
  /**
   * The nodes of the full step, when the renderer gets the nodes of one group only. The
   * rules for the full step (a code field makes the passkey button and the recovery code
   * button secondary) then use these nodes.
   */
  stepNodes?: Array<FlowNode | UnknownNode>;
  /** The IDs of the password fields that show their value. */
  revealed?: ReadonlySet<string>;
  /**
   * Show or hide the value of a password field, by the ID of the field. Without this
   * function, a password field has no control that shows the password.
   */
  onReveal?: (id: string) => void;
}

/* Attributes from the server that the renderer copies to an input. Other attributes are ignored. */
const INPUT_ATTRIBUTES = [
  'autocomplete',
  'inputmode',
  'maxlength',
  'minlength',
  'pattern',
  'placeholder',
  'autocapitalize',
  'spellcheck',
  'enterkeyhint',
] as const;

export const KNOWN_NODE_TYPES = ['input', 'button', 'passkey', 'text', 'image', 'redirect'] as const;

/** Return true if the renderer knows the node type. The renderer ignores other node types. */
export function isKnownNode(node: FlowNode | UnknownNode): node is FlowNode {
  return (KNOWN_NODE_TYPES as readonly string[]).includes(node.type);
}

/** Make an ID that is safe for HTML from a prefix and a node name. */
export function fieldId(prefix: string, name: string): string {
  return `${prefix}-${name.replace(/[^A-Za-z0-9_-]/g, '_')}`;
}

function messageClass(m: Message): string {
  return `oathid-message oathid-message-${m.type ?? 'info'}`;
}

/** Render the messages of a step. Error messages use `role="alert"`. */
export function renderStepMessages(messages: Message[] | undefined, t: Translate): TemplateResult | typeof nothing {
  if (!messages?.length) {
    return nothing;
  }
  return html`${messages.map(
    (m) => html`<p class=${messageClass(m)} role=${m.type === 'error' ? 'alert' : 'status'}>${t(m)}</p>`,
  )}`;
}

function renderFieldMessages(id: string, messages: Message[] | undefined, t: Translate): TemplateResult {
  return html`<ul class="oathid-field-messages" id=${id}>
    ${(messages ?? []).map((m) => html`<li class=${messageClass(m)}>${t(m)}</li>`)}
  </ul>`;
}

function inputType(node: InputNode): string {
  switch (node.input_type) {
    case 'email':
    case 'tel':
    case 'password':
    case 'checkbox':
    case 'hidden':
    case 'text':
      return node.input_type;
    default:
      return 'text';
  }
}

function attr(node: InputNode, name: (typeof INPUT_ATTRIBUTES)[number]): string | undefined {
  const value = node.attributes?.[name];
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}

/* The step of a new password. Its password field gets `new-password` if the server sends no autocomplete value. */
const PASSWORD_CREATE_STEP = 'password_create';

function defaultAutocomplete(node: InputNode, stepName: string): string | undefined {
  switch (node.input_type) {
    case 'code':
      return 'one-time-code';
    case 'email':
      return 'email';
    case 'tel':
      return 'tel';
    case 'password':
      return stepName === PASSWORD_CREATE_STEP ? 'new-password' : 'current-password';
    default:
      return undefined;
  }
}

/**
 * Return true if a hidden input can be the username of a password, for example in the
 * steps `password` and `password_create`. The server gives it `autocomplete` = `username`
 * and the identifier as its value. In a step with a password field, the renderer shows it
 * as a read-only username field. Thus a password manager keeps the identifier and the
 * password as a pair. In a different step, it stays a hidden input.
 */
export function isUsernameField(node: InputNode): boolean {
  const autocomplete = attr(node, 'autocomplete');
  return (
    node.input_type === 'hidden' &&
    typeof node.value === 'string' &&
    node.value !== '' &&
    !!autocomplete &&
    autocomplete.split(/\s+/).includes('username')
  );
}

/** Return the IDs for `aria-describedby`: the hint first, then the messages. */
function describedBy(hintId: string | undefined, messagesId: string, node: InputNode): string | undefined {
  const ids = [hintId, node.messages?.length ? messagesId : undefined].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

function renderHint(id: string | undefined, node: InputNode, ctx: RenderContext): TemplateResult | typeof nothing {
  return id && node.hint ? html`<p class="oathid-field-hint" id=${id}>${ctx.t(node.hint)}</p>` : nothing;
}

/*
 * The control that shows the value of a password field. Its label does not change, and
 * `aria-pressed` gives its state.
 */
function renderReveal(id: string, revealed: boolean, ctx: RenderContext): TemplateResult | typeof nothing {
  const onReveal = ctx.onReveal;
  if (!onReveal) {
    return nothing;
  }
  return html`<button
    type="button"
    class="oathid-button oathid-button-secondary oathid-reveal"
    aria-controls=${id}
    aria-pressed=${revealed ? 'true' : 'false'}
    @click=${() => onReveal(id)}
  >
    ${ctx.t('button.password_show')}
  </button>`;
}

/* The data of the step that an input needs. `username`: show a hidden input as the read-only username field. */
interface InputPlace {
  stepName: string;
  username: boolean;
}

function renderInput(node: InputNode, ctx: RenderContext, { stepName, username }: InputPlace): TemplateResult {
  const type = username ? 'text' : inputType(node);
  if (type === 'hidden') {
    return html`<input type="hidden" name=${node.name} .value=${node.value == null ? '' : String(node.value)} />`;
  }
  const id = fieldId(ctx.idPrefix, node.name);
  const messagesId = `${id}-messages`;
  const hintId = node.hint ? `${id}-hint` : undefined;
  const hasError = (node.messages ?? []).some((m) => m.type === 'error');
  const label = ctx.t(node.label ?? { key: `field.${node.name}`, text: node.name });

  if (type === 'checkbox') {
    return html`<div class="oathid-field oathid-check">
      <input
        type="checkbox"
        id=${id}
        name=${node.name}
        .checked=${node.value === true || node.value === 'true'}
        ?required=${!!node.required}
        aria-invalid=${hasError ? 'true' : 'false'}
        aria-describedby=${ifDefined(describedBy(hintId, messagesId, node))}
      />
      <label for=${id}>${label}</label>
      ${renderHint(hintId, node, ctx)} ${renderFieldMessages(messagesId, node.messages, ctx.t)}
    </div>`;
  }

  const isCode = node.input_type === 'code';
  const isPassword = type === 'password';
  /* A password field never shows a value from the server, a URL or a storage. */
  const value = isPassword || node.value == null ? '' : String(node.value);
  const revealed = isPassword && !!ctx.onReveal && !!ctx.revealed?.has(id);
  /* A value that is not words: no capital letters, and no spell check (also for a password that shows as text). */
  const literal = type === 'email' || type === 'tel' || isPassword || isCode || username || node.name === 'identifier';
  /* A phone number, and a field that can have a phone number, is left to right also in a right-to-left page. */
  const leftToRight = type === 'tel' || username || (node.name === 'identifier' && type === 'text');
  return html`<div class="oathid-field">
    <label for=${id}>${label}</label>
    ${renderHint(hintId, node, ctx)}
    <input
      type=${revealed ? 'text' : type}
      id=${id}
      name=${node.name}
      .value=${value}
      ?required=${!!node.required && !username}
      ?readonly=${username}
      dir=${ifDefined(leftToRight ? 'ltr' : undefined)}
      autocomplete=${ifDefined(username ? 'username' : (attr(node, 'autocomplete') ?? defaultAutocomplete(node, stepName)))}
      inputmode=${ifDefined(attr(node, 'inputmode') ?? (isCode ? 'numeric' : undefined))}
      maxlength=${ifDefined(attr(node, 'maxlength'))}
      minlength=${ifDefined(attr(node, 'minlength'))}
      pattern=${ifDefined(attr(node, 'pattern'))}
      placeholder=${ifDefined(attr(node, 'placeholder'))}
      autocapitalize=${ifDefined(attr(node, 'autocapitalize') ?? (literal ? 'off' : undefined))}
      spellcheck=${ifDefined(attr(node, 'spellcheck') ?? (literal ? 'false' : undefined))}
      enterkeyhint=${ifDefined(attr(node, 'enterkeyhint'))}
      aria-invalid=${hasError ? 'true' : 'false'}
      aria-describedby=${ifDefined(describedBy(hintId, messagesId, node))}
    />
    ${isPassword ? renderReveal(id, revealed, ctx) : nothing} ${renderFieldMessages(messagesId, node.messages, ctx.t)}
  </div>`;
}

function renderButton(node: ButtonNode, ctx: RenderContext, primary: boolean, secondary: boolean): TemplateResult {
  const label = ctx.t(node.label ?? { key: `button.${node.value}`, text: node.value });
  return html`<button
    type="submit"
    class=${primary ? 'oathid-button oathid-button-primary' : 'oathid-button oathid-button-secondary'}
    name=${node.name}
    value=${node.value}
    data-secondary=${secondary ? 'true' : 'false'}
    aria-disabled=${ctx.busy ? 'true' : 'false'}
  >
    ${label}
  </button>`;
}

function renderPasskey(node: PasskeyNode, ctx: RenderContext, primary: boolean): TemplateResult | typeof nothing {
  if (!ctx.passkeySupported) {
    return nothing;
  }
  const create = passkeyCeremony(node) === 'create';
  const fallback = create ? 'button.passkey.create' : 'button.passkey.sign_in';
  const label = node.label ? ctx.t(node.label) : ctx.t(fallback);
  return html`<button
      type="button"
      class=${primary ? 'oathid-button oathid-button-primary' : 'oathid-button oathid-button-secondary'}
      data-passkey=${node.name}
      aria-disabled=${ctx.busy ? 'true' : 'false'}
      @click=${() => ctx.onPasskey(node)}
    >
      ${label}
    </button>
    ${node.messages?.length ? renderFieldMessages(fieldId(ctx.idPrefix, node.name) + '-messages', node.messages, ctx.t) : nothing}`;
}

/** Return the values of a text node that are not empty strings. */
export function textValues(node: TextNode): string[] {
  return Array.isArray(node.values) ? node.values.filter((v): v is string => typeof v === 'string' && v !== '') : [];
}

/**
 * Render a text node. If the node has `values` (for example the recovery codes), the
 * renderer shows them as a list that is not translated, in a monospace font, with one
 * copy button. The button copies all values, one value on each line. The renderer keeps
 * the values only in the page: when the step changes, they go away.
 */
function renderText(node: TextNode, ctx: RenderContext, index: number): TemplateResult {
  const label = node.text ?? node.label;
  const text = label ? ctx.t(label) : '';
  const values = textValues(node);
  if (!values.length) {
    /* A text of the type error, for example "no method can give the level", is an alert. */
    return node.text?.type === 'error'
      ? html`<p class=${messageClass(node.text)} role="alert">${text}</p>`
      : html`<p class="oathid-text">${text}</p>`;
  }
  const id = fieldId(ctx.idPrefix, node.name ?? `values-${index}`);
  return html`<div class="oathid-text-values" data-node=${ifDefined(node.name)}>
    <p class="oathid-text" id=${`${id}-text`}>${text}</p>
    <ul class="oathid-values" translate="no" aria-labelledby=${`${id}-text`}>
      ${values.map((v) => html`<li>${v}</li>`)}
    </ul>
    ${ctx.onCopy
      ? html`<button
          type="button"
          class="oathid-button oathid-button-secondary oathid-copy"
          aria-describedby=${`${id}-text`}
          @click=${() => ctx.onCopy?.(values.join('\n'))}
        >
          ${ctx.t('button.copy_all')}
        </button>`
      : nothing}
  </div>`;
}

/**
 * Return true if a node is the text of a requested scope, for example in the `consent`
 * step. The name of the node starts with `scope.`.
 */
export function isScopeText(node: FlowNode): node is TextNode {
  return node.type === 'text' && !!node.name?.startsWith('scope.');
}

/* Render a sequence of scope texts as one list. */
function renderScopes(nodes: TextNode[], ctx: RenderContext): TemplateResult {
  return html`<ul class="oathid-scopes">
    ${nodes.map((node) => {
      const label = node.text ?? node.label;
      return html`<li data-scope=${ifDefined(node.name?.replace(/^scope\./, ''))}>${label ? ctx.t(label) : ''}</li>`;
    })}
  </ul>`;
}

/* The image types that an image node can have in a `data:` URL. */
const DATA_IMAGE = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/;

/**
 * Return the source of an image if it is safe, else undefined.
 * A safe source is a base64 `data:` URL of a PNG, JPEG, GIF, WebP or SVG image, or an
 * `https` URL. An `http` URL is permitted only for the hosts `localhost` and `127.0.0.1`.
 */
export function safeImageSrc(src: unknown): string | undefined {
  if (typeof src !== 'string' || !src) {
    return undefined;
  }
  if (src.startsWith('data:')) {
    return DATA_IMAGE.test(src) ? src : undefined;
  }
  return safeLinkUrl(src);
}

/* The hosts of an `http` URL that the renderer accepts, for development only. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Return the URL of a link if it is safe, else undefined.
 * A safe URL is an absolute `https` URL. An `http` URL is permitted only for the
 * hosts `localhost`, `127.0.0.1` and `[::1]`, for development.
 */
export function safeLinkUrl(url: unknown): string | undefined {
  if (typeof url !== 'string' || !url) {
    return undefined;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol === 'https:') {
    return parsed.href;
  }
  if (parsed.protocol === 'http:' && LOCAL_HOSTS.has(parsed.hostname)) {
    return parsed.href;
  }
  return undefined;
}

function positiveSize(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : undefined;
}

/**
 * Render an image node: the image with its text alternative from the label, and the
 * content of the image as text (for example the TOTP secret) with a copy button.
 * If the source is not safe, the renderer shows the text alternative in place of the image.
 */
function renderImage(node: ImageNode, ctx: RenderContext): TemplateResult {
  const id = fieldId(ctx.idPrefix, node.name);
  const nameKey = `image.${node.name}`;
  const alt = ctx.t(node.label ?? (nameKey in DEFAULT_TEXTS ? nameKey : 'image.default'));
  const src = safeImageSrc(node.src);
  const value = typeof node.value === 'string' && node.value ? node.value : undefined;
  const valueId = `${id}-value`;
  return html`<figure class="oathid-image" data-node=${node.name}>
    ${src
      ? html`<img src=${src} alt=${alt} width=${ifDefined(positiveSize(node.width))} height=${ifDefined(positiveSize(node.height))} />`
      : html`<p class="oathid-text">${alt}</p>`}
    ${value
      ? html`<figcaption class="oathid-image-value">
          <span id=${`${valueId}-label`}>${ctx.t(node.value_label ?? 'label.image_value')}</span>
          <code id=${valueId} translate="no">${value}</code>
          ${ctx.onCopy
            ? html`<button
                type="button"
                class="oathid-button oathid-button-secondary oathid-copy"
                aria-describedby=${`${valueId}-label`}
                @click=${() => ctx.onCopy?.(value)}
              >
                ${ctx.t('button.copy')}
              </button>`
            : nothing}
        </figcaption>`
      : nothing}
    ${node.messages?.length ? renderFieldMessages(`${id}-messages`, node.messages, ctx.t) : nothing}
  </figure>`;
}

/*
 * The names of the provider presets, for a redirect node without a label. They are brand
 * names, thus a translation does not change them. The renderer shows no brand logos.
 */
const PROVIDER_NAMES = new Map<string, string>([
  ['google', 'Google'],
  ['apple', 'Apple'],
  ['microsoft', 'Microsoft'],
  ['facebook', 'Facebook'],
  ['github', 'GitHub'],
]);

/**
 * Render a redirect node: a link to the start URL of a connection (social sign-in, OIDC or
 * SAML 2.0). The text is the label `button.connection` ("Continue with {name}") with the
 * name of the connection. The link opens the URL in the same window. It is a normal tab
 * stop, and the Enter key opens it. The node is not a value of a submit.
 *
 * The attributes `data-provider` (for example `google`) and `data-connection` (the
 * connection ID) let a theme add an icon. If the URL is not safe (see `safeLinkUrl`), the
 * renderer shows nothing.
 */
function renderRedirect(node: RedirectNode, ctx: RenderContext): TemplateResult | typeof nothing {
  const url = safeLinkUrl(node.url);
  if (!url) {
    return nothing;
  }
  const provider = typeof node.provider === 'string' && node.provider ? node.provider : undefined;
  const connection = typeof node.value === 'string' && node.value ? node.value : undefined;
  return html`<a
    class="oathid-button oathid-button-secondary oathid-redirect"
    href=${url}
    data-provider=${ifDefined(provider)}
    data-connection=${ifDefined(connection)}
    >${redirectText(node, provider, ctx)}</a
  >`;
}

/**
 * The text of a redirect node: the label with the name of the connection in `context.name`.
 * If the label has no name, a translation cannot show the name. Then the renderer uses the
 * name of a provider preset, else the English text of the server. A node without a label
 * and without a preset gets the text `button.connection_default`.
 */
function redirectText(node: RedirectNode, provider: string | undefined, ctx: RenderContext): string {
  const label = node.label;
  const name = label?.context?.name;
  if (label && typeof name === 'string' && name) {
    return ctx.t(label);
  }
  const preset = provider ? PROVIDER_NAMES.get(provider) : undefined;
  if (preset) {
    return ctx.t(label ?? 'button.connection', { ...label?.context, name: preset });
  }
  if (typeof label?.text === 'string' && label.text) {
    return label.text;
  }
  return ctx.t('button.connection_default');
}

/**
 * Render a sequence of `redirect` nodes as one group of links. Each connection has one link
 * (see `renderRedirect`). The text of each link has the name of the provider. Thus each
 * link has its own accessible name. With `primary`, the links have the style of a primary
 * action, for example in the step `connection` of the domain routing.
 */
function renderProviders(nodes: RedirectNode[], ctx: RenderContext, primary: boolean): TemplateResult | typeof nothing {
  /* The renderer shows no link with a URL that is not safe. A group without links shows nothing. */
  const links = nodes.map((node) => renderRedirect(node, ctx)).filter((link) => link !== nothing);
  if (!links.length) {
    return nothing;
  }
  return html`<div class="oathid-providers" role="group" data-primary=${primary ? 'true' : 'false'}>${links}</div>`;
}

/*
 * Button values of actions that do not send the fields of the step, for example "Send a
 * new code", or "Deny" in the `consent` step.
 */
const SECONDARY_ACTIONS = new Set(['resend', 'skip', 'cancel', 'back', 'deny']);

/**
 * Return true if a button is a secondary action. The attribute `variant` of the node
 * decides first. Else the values `resend`, `skip`, `cancel`, `back` and `deny` are secondary.
 */
export function isSecondaryButton(node: ButtonNode): boolean {
  const variant = node.attributes?.variant;
  if (variant === 'secondary') {
    return true;
  }
  if (variant === 'primary') {
    return false;
  }
  return SECONDARY_ACTIONS.has(node.value);
}

/**
 * Return true if the only purpose of a step is to make a passkey, for example the step
 * `passkey_enroll` after a sign-in or a recovery. Such a step has one or more passkey
 * nodes with the ceremony `create`. Its other nodes are only texts without values, hidden
 * inputs and secondary buttons (for example "Not now"). A field, a passkey sign-in, an
 * image, a redirect, a text with values or a primary button gives the step a different
 * purpose. The renderer does not show a node of an unknown type, thus this function
 * ignores such a node.
 */
export function isPasskeyCreationStep(step: Step): boolean {
  let creates = 0;
  for (const node of step.nodes.filter(isKnownNode)) {
    if (node.type === 'passkey') {
      if (passkeyCeremony(node) !== 'create') {
        return false;
      }
      creates++;
    } else if (node.type === 'input') {
      if (node.input_type !== 'hidden') {
        return false;
      }
    } else if (node.type === 'text') {
      if (textValues(node).length) {
        return false;
      }
    } else if (node.type !== 'button' || !isSecondaryButton(node)) {
      return false;
    }
  }
  return creates > 0;
}

/**
 * Change a step that only makes a passkey (see `isPasskeyCreationStep`) for a browser
 * without WebAuthn. The person cannot make a passkey in this browser, thus:
 *
 * - The passkey nodes go away.
 * - The texts of the step go away, except the errors. `notice` takes the position and the
 *   group of the first text, or of the first passkey node if the step has no text.
 * - The button `skip` (else the first button) becomes the primary action. The button
 *   `skip` gets the label `button.continue`. Each button keeps its name and its value,
 *   thus the submit sends the same values as before (for example `action` = `skip`).
 */
export function withoutPasskeyCreation(step: Step, notice: Message): Step {
  const known = step.nodes.filter(isKnownNode);
  const primary = known.find((n) => n.type === 'button' && n.value === 'skip') ?? known.find((n) => n.type === 'button');
  const hasText = known.some((n) => n.type === 'text' && n.text?.type !== 'error');
  const nodes: Array<FlowNode | UnknownNode> = [];
  let placed = false;
  for (const node of step.nodes) {
    const replaced = node.type === 'text' && (node as TextNode).text?.type !== 'error';
    if (replaced || node.type === 'passkey') {
      if (!placed && (replaced || !hasText)) {
        const group = nodeGroup(node);
        nodes.push({ type: 'text', name: 'passkey_unsupported', text: notice, ...(group ? { group } : {}) });
        placed = true;
      }
      continue;
    }
    if (node === primary) {
      const button = node as ButtonNode;
      nodes.push({
        ...button,
        ...(button.value === 'skip' ? { label: { key: 'button.continue', text: DEFAULT_TEXTS['button.continue']! } } : {}),
        attributes: { ...button.attributes, variant: 'primary' },
      });
      continue;
    }
    nodes.push(node);
  }
  return { ...step, nodes };
}

/**
 * Return true if a button is a secondary action in its step. In a step with a code field
 * (for example the second factor), the button `method` = `recovery_code` is also secondary:
 * it changes the method to a recovery code, and does not send the code field. In a step
 * without a code field (for example the identifier step of the recovery), it sends the fields.
 */
export function isSecondaryInStep(node: ButtonNode, hasCodeField: boolean): boolean {
  return isSecondaryButton(node) || (hasCodeField && node.name === 'method' && node.value === 'recovery_code');
}

/**
 * Render the nodes of a step. Unknown node types show nothing.
 * The first action that is not secondary (a button or a passkey button) is the primary action.
 * If the step has fields but only secondary buttons or no button, the renderer adds a
 * "Continue" submit button after the last field, before the next button or secondary
 * passkey button. The Enter key in a field uses the
 * first submit button, thus Enter sends the fields and not, for example, "resend".
 * A passkey button is a secondary action if the step has a code field (for example the
 * second factor: a TOTP code or a passkey), or if it has conditional mediation and a field.
 * Thus the submit of the code stays the primary action.
 * A sequence of scope texts (see `isScopeText`) shows as one list. A sequence of
 * `redirect` nodes shows as one group of links (see `renderProviders`).
 */
export function renderNodes(step: Step, ctx: RenderContext): TemplateResult {
  const nodes = step.nodes.filter(isKnownNode);
  const hasField = nodes.some((n) => n.type === 'input' && n.input_type !== 'hidden');
  /* A form of one group obeys the rules of the full step. */
  const stepNodes = (ctx.stepNodes ?? step.nodes).filter(isKnownNode);
  const stepHasField = stepNodes.some((n) => n.type === 'input' && n.input_type !== 'hidden');
  const hasCodeField = stepNodes.some((n) => n.type === 'input' && n.input_type === 'code');
  const hasPasswordField = stepNodes.some((n) => n.type === 'input' && n.input_type === 'password');
  const hasPrimaryButton = nodes.some((n) => n.type === 'button' && !isSecondaryInStep(n as ButtonNode, hasCodeField));
  const lastField = nodes.findLastIndex((n) => n.type === 'input' && n.input_type !== 'hidden');
  let needsContinue = hasField && !hasPrimaryButton;
  let primaryUsed = false;
  const takePrimary = () => {
    const primary = !primaryUsed;
    primaryUsed = true;
    return primary;
  };
  const continueButton = () => {
    needsContinue = false;
    return html`<button type="submit" class=${takePrimary() ? 'oathid-button oathid-button-primary' : 'oathid-button oathid-button-secondary'} aria-disabled=${ctx.busy ? 'true' : 'false'}>
      ${ctx.t('button.continue')}
    </button>`;
  };
  const parts: unknown[] = [];
  let scopes: TextNode[] = [];
  let providers: RedirectNode[] = [];
  /*
   * In a step without a field and a primary action (the step `connection`), the link of a
   * connection is the primary action. The rule uses the nodes of the full step, also in a
   * form of one group.
   */
  const providersPrimary =
    !stepHasField &&
    !stepNodes.some((n) => n.type === 'button' && !isSecondaryInStep(n as ButtonNode, hasCodeField)) &&
    !stepNodes.some((n) => n.type === 'passkey' && ctx.passkeySupported);
  const flushScopes = () => {
    if (scopes.length) {
      parts.push(renderScopes(scopes, ctx));
      scopes = [];
    }
  };
  const flushProviders = () => {
    if (providers.length) {
      parts.push(renderProviders(providers, ctx, providersPrimary));
      providers = [];
    }
  };
  for (const [index, node] of nodes.entries()) {
    if (isScopeText(node)) {
      flushProviders();
      scopes.push(node);
      continue;
    }
    flushScopes();
    if (node.type === 'redirect') {
      providers.push(node as RedirectNode);
      continue;
    }
    flushProviders();
    parts.push(renderNode(node, index));
  }
  flushScopes();
  flushProviders();
  return html`${parts}${needsContinue ? continueButton() : nothing}`;

  function renderNode(node: FlowNode, index: number): TemplateResult | typeof nothing {
    const afterFields = index > lastField;
    switch (node.type) {
      case 'input':
        /* A new step gets new fields. Thus a field never keeps a value that the person typed in a different step. */
        return html`${keyed(
          `${step.name}\u0000${node.name}`,
          renderInput(node as InputNode, ctx, { stepName: step.name, username: hasPasswordField && isUsernameField(node as InputNode) }),
        )}`;
      case 'button': {
        const button = node as ButtonNode;
        const before = needsContinue && afterFields ? continueButton() : nothing;
        const secondary = isSecondaryInStep(button, hasCodeField);
        return html`${before}${renderButton(button, ctx, secondary ? false : takePrimary(), secondary)}`;
      }
      case 'passkey': {
        const passkey = node as PasskeyNode;
        if (!ctx.passkeySupported) {
          return nothing;
        }
        /* The autofill of the field shows the passkeys, or the code is the main action. The modal button is a second action. */
        const secondary = hasCodeField || (passkey.mediation === 'conditional' && stepHasField);
        const before = needsContinue && afterFields && secondary ? continueButton() : nothing;
        return html`${before}${renderPasskey(passkey, ctx, secondary ? false : takePrimary())}`;
      }
      case 'text':
        return renderText(node as TextNode, ctx, index);
      case 'image':
        return renderImage(node as ImageNode, ctx);
      case 'redirect':
        return renderRedirect(node as RedirectNode, ctx);
      default:
        return nothing;
    }
  }
}

/**
 * Return the groups of a step (the `group` member of the nodes), in the order of the
 * first node of each group. A step without groups gives an empty list.
 */
export function stepGroups(step: Step): string[] {
  const groups: string[] = [];
  for (const node of step.nodes) {
    const group = nodeGroup(node);
    if (isKnownNode(node) && group && !groups.includes(group)) {
      groups.push(group);
    }
  }
  return groups;
}

/** Return the group of a node, or an empty string for a node without a group. */
export function nodeGroup(node: FlowNode | UnknownNode): string {
  return typeof node.group === 'string' ? node.group : '';
}

/** A block of a step with groups: the nodes of one group, or a run of nodes without a group. */
export interface StepBlock {
  /** The group, or an empty string for nodes without a group. */
  group: string;
  nodes: Array<FlowNode | UnknownNode>;
}

/**
 * Divide the nodes of a step into blocks. Each group is one block, at the position of the
 * first node of the group. Each run of nodes without a group is one block at its position.
 */
export function stepBlocks(step: Step): StepBlock[] {
  const blocks: StepBlock[] = [];
  for (const node of step.nodes) {
    const group = nodeGroup(node);
    const last = blocks[blocks.length - 1];
    const existing = group ? blocks.find((b) => b.group === group) : last && !last.group ? last : undefined;
    if (existing) {
      existing.nodes.push(node);
    } else {
      blocks.push({ group, nodes: [node] });
    }
  }
  return blocks;
}

/* A hidden input without a group applies to the full step. Thus each group sends it. */
function inGroup(node: FlowNode | UnknownNode, group: string | undefined): boolean {
  if (group === undefined) {
    return true;
  }
  if (node.type === 'input' && (node as InputNode).input_type === 'hidden' && !nodeGroup(node)) {
    return true;
  }
  return nodeGroup(node) === group;
}

/**
 * Collect the values of a form for a submit.
 * A checkbox gives a boolean. The button that submitted the form gives its name and value.
 * A secondary button (for example "resend" or "skip") sends only its value and the hidden inputs.
 * With `group`, the function sends only the inputs of that group (an empty string for the
 * nodes without a group), and the hidden inputs without a group. Each form of a step with
 * groups uses this filter.
 */
export function collectValues(
  step: Step,
  form: HTMLFormElement,
  submitter?: HTMLElement | null,
  group?: string,
): Record<string, unknown> {
  if (submitter instanceof HTMLButtonElement && submitter.name && submitter.dataset.secondary === 'true') {
    return { ...hiddenValues(step, group), [submitter.name]: submitter.value };
  }
  const values: Record<string, unknown> = {};
  for (const node of step.nodes) {
    if (node.type !== 'input' || !node.name || !inGroup(node, group)) {
      continue;
    }
    if ((node as InputNode).input_type === 'hidden') {
      /* The form of a different section can have the hidden input. Thus use the value of the node. */
      values[node.name] = (node as InputNode).value ?? '';
      continue;
    }
    const input = form.elements.namedItem(node.name);
    if (!(input instanceof HTMLInputElement)) {
      continue;
    }
    values[node.name] = (node as InputNode).input_type === 'checkbox' ? input.checked : input.value;
  }
  if (submitter instanceof HTMLButtonElement && submitter.name) {
    values[submitter.name] = submitter.value;
  }
  return values;
}

/**
 * Return the hidden input values of a step. A passkey submit sends them with the credential.
 * With `group`, the function gives only the hidden inputs of that group and the hidden
 * inputs without a group.
 */
export function hiddenValues(step: Step, group?: string): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const node of step.nodes) {
    if (node.type === 'input' && (node as InputNode).input_type === 'hidden' && node.name && inGroup(node, group)) {
      values[node.name] = (node as InputNode).value ?? '';
    }
  }
  return values;
}
