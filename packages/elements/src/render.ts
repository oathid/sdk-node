import { html, nothing, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import {
  passkeyCeremony,
  type ButtonNode,
  type FlowNode,
  type InputNode,
  type Message,
  type PasskeyNode,
  type Step,
  type TextNode,
  type UnknownNode,
} from '@oathid/flow';
import type { Translate } from './i18n.js';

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

export const KNOWN_NODE_TYPES = ['input', 'button', 'passkey', 'text'] as const;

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

function defaultAutocomplete(node: InputNode): string | undefined {
  if (node.input_type === 'code') {
    return 'one-time-code';
  }
  if (node.input_type === 'email') {
    return 'email';
  }
  if (node.input_type === 'tel') {
    return 'tel';
  }
  return undefined;
}

function renderInput(node: InputNode, ctx: RenderContext): TemplateResult {
  const type = inputType(node);
  const value = node.value;
  if (type === 'hidden') {
    return html`<input type="hidden" name=${node.name} .value=${value == null ? '' : String(value)} />`;
  }
  const id = fieldId(ctx.idPrefix, node.name);
  const messagesId = `${id}-messages`;
  const hasError = (node.messages ?? []).some((m) => m.type === 'error');
  const describedBy = node.messages?.length ? messagesId : undefined;
  const label = ctx.t(node.label ?? { key: `field.${node.name}`, text: node.name });

  if (type === 'checkbox') {
    return html`<div class="oathid-field oathid-check">
      <input
        type="checkbox"
        id=${id}
        name=${node.name}
        .checked=${value === true || value === 'true'}
        ?required=${!!node.required}
        aria-invalid=${hasError ? 'true' : 'false'}
        aria-describedby=${ifDefined(describedBy)}
      />
      <label for=${id}>${label}</label>
      ${renderFieldMessages(messagesId, node.messages, ctx.t)}
    </div>`;
  }

  const isCode = node.input_type === 'code';
  return html`<div class="oathid-field">
    <label for=${id}>${label}</label>
    <input
      type=${type}
      id=${id}
      name=${node.name}
      .value=${value == null ? '' : String(value)}
      ?required=${!!node.required}
      autocomplete=${ifDefined(attr(node, 'autocomplete') ?? defaultAutocomplete(node))}
      inputmode=${ifDefined(attr(node, 'inputmode') ?? (isCode ? 'numeric' : undefined))}
      maxlength=${ifDefined(attr(node, 'maxlength'))}
      minlength=${ifDefined(attr(node, 'minlength'))}
      pattern=${ifDefined(attr(node, 'pattern'))}
      placeholder=${ifDefined(attr(node, 'placeholder'))}
      autocapitalize=${ifDefined(attr(node, 'autocapitalize') ?? (type === 'email' || isCode ? 'off' : undefined))}
      spellcheck=${ifDefined(attr(node, 'spellcheck') ?? (type === 'email' || isCode ? 'false' : undefined))}
      enterkeyhint=${ifDefined(attr(node, 'enterkeyhint'))}
      aria-invalid=${hasError ? 'true' : 'false'}
      aria-describedby=${ifDefined(describedBy)}
    />
    ${renderFieldMessages(messagesId, node.messages, ctx.t)}
  </div>`;
}

function renderButton(node: ButtonNode, ctx: RenderContext, primary: boolean): TemplateResult {
  const label = ctx.t(node.label ?? { key: `button.${node.value}`, text: node.value });
  return html`<button
    type="submit"
    class=${primary ? 'oathid-button oathid-button-primary' : 'oathid-button oathid-button-secondary'}
    name=${node.name}
    value=${node.value}
    data-secondary=${isSecondaryButton(node) ? 'true' : 'false'}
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

function renderText(node: TextNode, ctx: RenderContext): TemplateResult {
  const label = node.text ?? node.label;
  return html`<p class="oathid-text">${label ? ctx.t(label) : ''}</p>`;
}

/* Button values of actions that do not send the fields of the step, for example "Send a new code". */
const SECONDARY_ACTIONS = new Set(['resend', 'skip', 'cancel', 'back']);

/**
 * Return true if a button is a secondary action. The attribute `variant` of the node
 * decides first. Else the values `resend`, `skip`, `cancel` and `back` are secondary.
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
 * Render the nodes of a step. Unknown node types show nothing.
 * The first action that is not secondary (a button or a passkey button) is the primary action.
 * If the step has fields but only secondary buttons or no button, the renderer adds a
 * "Continue" submit button before the other buttons. The Enter key in a field uses the
 * first submit button, thus Enter sends the fields and not, for example, "resend".
 */
export function renderNodes(step: Step, ctx: RenderContext): TemplateResult {
  const nodes = step.nodes.filter(isKnownNode);
  const hasField = nodes.some((n) => n.type === 'input' && n.input_type !== 'hidden');
  const hasPrimaryButton = nodes.some((n) => n.type === 'button' && !isSecondaryButton(n as ButtonNode));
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
  const parts = nodes.map((node) => {
    switch (node.type) {
      case 'input':
        return renderInput(node as InputNode, ctx);
      case 'button': {
        const button = node as ButtonNode;
        const before = needsContinue ? continueButton() : nothing;
        const primary = isSecondaryButton(button) ? false : takePrimary();
        return html`${before}${renderButton(button, ctx, primary)}`;
      }
      case 'passkey': {
        const passkey = node as PasskeyNode;
        if (passkey.mediation === 'conditional' && hasField) {
          /* The autofill of the field shows the passkeys. The modal button is a second action. */
          return renderPasskey(passkey, ctx, false);
        }
        return renderPasskey(passkey, ctx, ctx.passkeySupported ? takePrimary() : false);
      }
      case 'text':
        return renderText(node as TextNode, ctx);
      default:
        return nothing;
    }
  });
  return html`${parts}${needsContinue ? continueButton() : nothing}`;
}

/**
 * Collect the values of a form for a submit.
 * A checkbox gives a boolean. The button that submitted the form gives its name and value.
 * A secondary button (for example "resend" or "skip") sends only its value and the hidden inputs.
 */
export function collectValues(step: Step, form: HTMLFormElement, submitter?: HTMLElement | null): Record<string, unknown> {
  if (submitter instanceof HTMLButtonElement && submitter.name && submitter.dataset.secondary === 'true') {
    return { ...hiddenValues(step), [submitter.name]: submitter.value };
  }
  const values: Record<string, unknown> = {};
  for (const node of step.nodes) {
    if (node.type !== 'input' || !node.name) {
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

/** Return the hidden input values of a step. A passkey submit sends them with the credential. */
export function hiddenValues(step: Step): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const node of step.nodes) {
    if (node.type === 'input' && (node as InputNode).input_type === 'hidden' && node.name) {
      values[node.name] = (node as InputNode).value ?? '';
    }
  }
  return values;
}
