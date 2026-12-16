import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import {
  EmailCodeLockedError,
  FlowClient,
  FlowExpiredError,
  NetworkError,
  PasskeyError,
  ProblemError,
  RateLimitedError,
  StepMismatchError,
  getPasskey,
  hasErrors,
  OathIDError,
  isConditionalMediationAvailable,
  isPasskeySupported,
  passkeyCeremony,
  runPasskeyNode,
  type Flow,
  type FlowNode,
  type FlowResult,
  type FlowType,
  type PasskeyNode,
  type PasskeyRequestOptionsJSON,
  type Step,
  type Theme,
} from '@oathid/flow';
import { DEFAULT_TEXTS, createTranslator, formatNumber, isTestLocale, localeDirection, pluralKey, type Translate } from './i18n';
import {
  collectValues,
  hiddenValues,
  isKnownNode,
  isPasskeyCreationStep,
  nodeGroup,
  renderNodes,
  renderStepMessages,
  stepBlocks,
  stepGroups,
  withoutPasskeyCreation,
  type RenderContext,
  type StepBlock,
} from './render';
import { installStyles } from './styles';
import { connectionAutoOpenUrl } from './connections';
import { applyTheme, colorMode } from '@oathid/theme';

type Status = 'loading' | 'ready' | 'complete' | 'ended';

interface Banner {
  text: string;
  traceId?: string;
  /** A next action next to the message. `passkey` starts a new flow for a passkey sign-in. */
  action?: 'passkey';
  /** Show the link to the account recovery next to the message. */
  recovery?: boolean;
}

/** The detail of the `oathid-complete` event. */
export interface FlowCompleteDetail {
  flow: Flow;
  result: FlowResult | null;
}

/** The detail of the `oathid-flow-start` and `oathid-flow-change` events. */
export interface FlowChangeDetail {
  flow: Flow;
}

let nextId = 0;

/**
 * Return the label key of the text of a result: the first key that exists of
 * `status.complete.<flow type>.<result type>`, `status.complete.<result type>` and
 * `status.complete.default`.
 */
export function resultTextKey(
  flowType: string | undefined,
  result: { type?: unknown; [extra: string]: unknown } | null | undefined,
  exists: (key: string) => boolean = (key) => key in DEFAULT_TEXTS,
): string {
  const type = typeof result?.type === 'string' ? result.type : '';
  const keys = type ? [`status.complete.${flowType ?? ''}.${type}`, `status.complete.${type}`] : [];
  return keys.find((key) => exists(key)) ?? 'status.complete.default';
}

/* The end states that are not permanent. "Try again" reads the same flow again. */
const RETRYABLE_END_TEXTS = new Set(['', 'error.network', 'error.unknown']);

/* The end states of a sign-in flow that offer the account recovery. */
const RECOVERY_END_TEXTS = new Set(['error.flow_failed']);

/*
 * The steps of a sign-in flow after the person is signed in. They do not offer the recovery.
 * The steps `profile` and `link_connection` come after a sign-in (Preview 3).
 */
const SIGNED_IN_STEPS = new Set(['passkey_enroll', 'consent', 'profile', 'link_connection']);

/* The value of `link-error` after a magic link that is not valid, and the text of that end state. */
const LINK_EXPIRED = 'expired';
const LINK_EXPIRED_TEXT = 'error.link_expired';

/* The step of the password of a known identifier. It shows the link "Forgot your password?". */
const PASSWORD_STEP = 'password';

/* The flow types that only the server starts. The end session endpoint starts a `logout` flow. */
const SERVER_STARTED_FLOWS = new Set(['logout']);

/**
 * Make the link to the account recovery. The link keeps the client, the return URL and the
 * locale of the current flow, thus the recovery flow starts for the same app. A parameter
 * that is in `href` already stays unchanged. Return undefined if `href` is not an http or
 * https URL.
 */
export function recoveryLink(
  href: string | null | undefined,
  params: { client_id?: string | null; return_to?: string | null; locale?: string | null } = {},
  base?: string,
): string | undefined {
  const safe = safeRedirect(href, base);
  if (!safe) {
    return undefined;
  }
  const url = new URL(safe);
  for (const [name, value] of Object.entries(params)) {
    if (value && !url.searchParams.has(name)) {
      url.searchParams.set(name, value);
    }
  }
  return url.href;
}

/** Return the URL if it is an http or https URL, else undefined. */
export function safeRedirect(url: string | null | undefined, base?: string): string | undefined {
  if (!url) {
    return undefined;
  }
  try {
    const parsed = new URL(url, base ?? globalThis.location?.href);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * `<oathid-flow>`: the generic flow component.
 *
 * It reads a flow from the Flow API and renders the nodes of the current step.
 * A new flow or a new step needs no new code. It renders into the light DOM.
 *
 * Attributes: `flow` (the flow ID), `flow-type`, `base-url`, `client-id`, `return-to`,
 * `auto-start` (start a flow if `flow` is empty), `no-redirect`, `no-theme` and
 * `recovery-href` (the link to the account recovery of a `sign_in` flow, and of the
 * `password` step in each flow).
 *
 * Events: `oathid-flow-start` and `oathid-flow-change` (a new flow ID), `oathid-step`
 * (a new step), and `oathid-complete` (the flow has a result; cancel the event to stop the redirect).
 */
export class OathIDFlowElement extends LitElement {
  static override properties = {
    flowId: { type: String, attribute: 'flow' },
    flowType: { type: String, attribute: 'flow-type' },
    baseUrl: { type: String, attribute: 'base-url' },
    clientId: { type: String, attribute: 'client-id' },
    returnTo: { type: String, attribute: 'return-to' },
    autoStart: { type: Boolean, attribute: 'auto-start' },
    locale: { type: String },
    noRedirect: { type: Boolean, attribute: 'no-redirect' },
    noTheme: { type: Boolean, attribute: 'no-theme' },
    logo: { type: String },
    logoDark: { type: String, attribute: 'logo-dark' },
    logoAlt: { type: String, attribute: 'logo-alt' },
    recoveryHref: { type: String, attribute: 'recovery-href' },
    linkError: { type: String, attribute: 'link-error' },
    theme: { attribute: false },
    flow: { attribute: false },
    status: { state: true },
    busy: { state: true },
    banner: { state: true },
    notice: { state: true },
    messageGroup: { state: true },
    revealed: { state: true },
  };

  flowId = '';
  flowType: FlowType = 'sign_in';
  baseUrl = '';
  clientId = '';
  returnTo = '';
  autoStart = false;
  /**
   * The locale that the page wants, for example from the URL. The component sends it in the
   * `locale` field of the start request. The server is the authority for the locale of a
   * flow: the component uses `flow.locale`. Only a registered test locale stays, because
   * the server does not support it.
   */
  locale = '';
  /**
   * Open no different page without a click: no redirect after the result, and no automatic
   * open of the start URL of the step `connection`. The screen shows a link in each case.
   */
  noRedirect = false;
  noTheme = false;
  /** The default logo. The logo of the theme of the tenant replaces it. */
  logo = '';
  /** The default logo for the dark mode. */
  logoDark = '';
  /** The alt text of the default logo, for example the product name. */
  logoAlt = '';
  /**
   * The link to the account recovery, for example `/recovery`. A `sign_in` flow shows it as
   * a next action. The `password` step of each flow shows it as "Forgot your password?".
   * The link gets the client, the return URL and the locale of the flow. Without this
   * attribute, the screen shows no link to the recovery.
   */
  recoveryHref = '';
  /**
   * `expired`: the link page of a magic link sent the browser here, because the token is
   * not valid (`?link_error=expired`). Without a flow, the screen shows `error.link_expired`
   * and the button `button.sign_in`, which starts a new flow.
   */
  linkError = '';
  theme: Theme | null = null;
  flow: Flow | null = null;
  protected status: Status = 'loading';
  protected busy = false;
  protected banner: Banner | null = null;
  /** A status text for the live region, for example "The text is copied." */
  protected notice = '';
  /**
   * In a step with groups: the group of the last submit. Its form shows the messages of the
   * step and the error banner. An empty string is the block of the nodes without a group.
   */
  protected messageGroup: string | undefined;
  /**
   * The IDs of the password fields that show their value. A new step hides each password.
   * The component keeps no password: the value stays in the field only.
   */
  protected revealed: ReadonlySet<string> = new Set();
  /** The group of the submit in progress. */
  protected submitGroup: string | undefined;
  /** The section (`data-section`) that gets the focus after the next render. */
  protected focusSection: string | undefined;

  private clientInstance: FlowClient | undefined;
  protected readonly idPrefix = `oathid-${++nextId}`;
  private translator: Translate | undefined;
  private themeLoadedFor: string | undefined;
  private conditional: { key: string; controller: AbortController } | undefined;
  private passkeyBusy = false;
  private lastStepKey = '';
  protected focusAfterRender: 'step' | 'error' | 'title' | undefined;
  /* True after a response with an error for the same step: the next render removes the values of the password fields. */
  private clearPasswords = false;
  private endedText = '';
  private loadSeq = 0;
  /* True if the last start of a new flow did not complete. Then "Try again" starts a new flow again. */
  private startFailed = false;
  protected readonly passkeySupported = isPasskeySupported();

  /** The Flow API client. Set it to use a client with different options. */
  get client(): FlowClient {
    if (!this.clientInstance) {
      this.clientInstance = new FlowClient({ baseUrl: this.baseUrl, mode: 'browser' });
    }
    return this.clientInstance;
  }

  set client(value: FlowClient) {
    this.clientInstance = value;
  }

  /* Render into the light DOM. See styles.ts. */
  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    installStyles(this.ownerDocument);
    this.classList.add('oathid-root');
    this.darkQuery = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    this.darkQuery?.addEventListener('change', this.onSchemeChange);
    if (typeof MutationObserver === 'function') {
      this.modeObserver = new MutationObserver(this.onSchemeChange);
      this.modeObserver.observe(this.ownerDocument.documentElement, {
        attributes: true,
        attributeFilter: ['data-oathid-theme'],
        subtree: true,
      });
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.abortConditional();
    this.darkQuery?.removeEventListener('change', this.onSchemeChange);
    this.modeObserver?.disconnect();
    this.modeObserver = undefined;
  }

  /*
   * The light colors of a theme apply in the light mode, and its dark colors (tokens_dark) in
   * the dark mode. Apply the theme again when the mode of the system changes, or when the
   * page changes the attribute data-oathid-theme.
   */
  private darkQuery: MediaQueryList | undefined;
  private modeObserver: MutationObserver | undefined;
  private readonly onSchemeChange = (): void => {
    if (this.theme) {
      applyTheme(this.theme, this, { mode: colorMode(this) });
    }
  };

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('theme') || !this.translator) {
      this.translator = createTranslator({ lang: this.pageLang(), overrides: this.theme?.texts });
      if (this.theme) {
        applyTheme(this.theme, this, { mode: colorMode(this) });
      }
    }
    if (changed.has('baseUrl') && changed.get('baseUrl') !== undefined) {
      this.clientInstance = undefined;
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    /* An empty flow ID starts a flow in firstUpdated(), if auto-start is set. */
    if (changed.has('flowId') && this.flowId && this.flow?.id !== this.flowId) {
      void this.load();
    }
    if (this.clearPasswords) {
      this.clearPasswords = false;
      for (const input of Array.from(this.querySelectorAll<HTMLInputElement>('input[type="password"]'))) {
        input.value = '';
      }
    }
    this.applyFocus();
    void this.armConditional();
  }

  override firstUpdated(): void {
    if (!this.flowId && !this.flow) {
      void this.load();
    }
  }

  /** The translate function of the component. */
  protected get t(): Translate {
    return this.translator ?? createTranslator({ lang: this.pageLang() });
  }

  protected pageLang(): string {
    return this.closest('[lang]')?.getAttribute('lang') || this.ownerDocument?.documentElement.lang || 'en';
  }

  /** Read the flow again from the server. */
  async reload(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.status = 'loading';
    this.banner = null;
    this.startFailed = false;
    try {
      let flow: Flow;
      if (this.flowId) {
        flow = await this.client.get(this.flowId);
      } else if (this.linkError === LINK_EXPIRED) {
        /* No flow: the theme of the client of the query applies. */
        void this.loadTheme({});
        this.end(LINK_EXPIRED_TEXT);
        return;
      } else if (this.autoStart) {
        flow = await this.startFlow();
      } else {
        this.end('error.flow_missing');
        return;
      }
      if (seq === this.loadSeq) {
        this.handleFlow(flow);
      }
    } catch (error) {
      if (seq === this.loadSeq) {
        this.handleError(error, true);
      }
    }
  }

  private async startFlow(): Promise<Flow> {
    if (!this.canStartFlow()) {
      throw new OathIDError('flow_start_refused', 'Only the server starts a flow of this type.');
    }
    const clientId = this.knownClientId();
    if (!clientId) {
      throw new OathIDError('client_id_required', 'A new flow needs a client ID.');
    }
    const request: { type: FlowType; client_id: string; return_to?: string; locale?: string } = {
      type: this.flowType,
      client_id: clientId,
    };
    if (this.locale) {
      request.locale = this.locale;
    }
    const returnTo = this.flow?.return_to ?? this.returnTo;
    if (returnTo) {
      request.return_to = returnTo;
    }
    const flow = await this.client.start(request);
    this.flowId = flow.id;
    this.flow = flow;
    this.emit<FlowChangeDetail>('oathid-flow-start', { flow });
    return flow;
  }

  /** The client ID of the current flow, or of the `client-id` attribute. */
  protected knownClientId(): string {
    return this.flow?.client_id || this.clientId || '';
  }

  /**
   * Return true if the component can start a flow of its type. Only the server starts a
   * `logout` flow. For such a type, the component starts no flow, also with `auto-start`,
   * and its end states do not offer "Start again".
   */
  protected canStartFlow(): boolean {
    return !SERVER_STARTED_FLOWS.has(this.flow?.type ?? this.flowType);
  }

  /** Start a new flow of the same type, for example after the flow expired. */
  async startAgain(options: { banner?: Banner } = {}): Promise<void> {
    /* Only the server starts a flow of this type. The current state stays. */
    if (!this.canStartFlow()) {
      return;
    }
    this.abortConditional();
    this.status = 'loading';
    this.banner = null;
    try {
      const flow = await this.startFlow();
      this.emit<FlowChangeDetail>('oathid-flow-change', { flow });
      this.startFailed = false;
      this.handleFlow(flow);
      if (options.banner) {
        this.banner = options.banner;
      }
    } catch (error) {
      this.startFailed = true;
      this.handleError(error, true);
    }
  }

  protected handleFlow(flow: Flow): void {
    const group = this.submitGroup;
    this.submitGroup = undefined;
    this.messageGroup = undefined;
    this.flow = flow;
    /* The locale of the flow sets the language and the direction (the server is the authority). */
    if (
      !isTestLocale(this.locale) &&
      typeof flow.locale === 'string' &&
      flow.locale &&
      flow.locale !== this.getAttribute('lang')
    ) {
      this.setAttribute('lang', flow.locale);
      this.setAttribute('dir', localeDirection(flow.locale));
      this.translator = undefined;
      this.requestUpdate();
    }
    if (flow.id !== this.flowId) {
      this.flowId = flow.id;
    }
    void this.loadTheme(flow);
    if (flow.state === 'completed' || flow.result) {
      this.complete(flow);
      return;
    }
    if (flow.state === 'expired') {
      this.end('error.flow_expired');
      return;
    }
    if (flow.state === 'failed') {
      this.end('error.flow_failed');
      return;
    }
    if (!flow.step) {
      this.end('error.unknown');
      return;
    }
    this.status = 'ready';
    const key = `${flow.id}:${flow.step.name}`;
    const sameStep = key === this.lastStepKey;
    if (!sameStep) {
      this.lastStepKey = key;
      this.revealed = new Set();
      this.focusAfterRender = 'step';
      this.emit('oathid-step', { flow });
    } else if (group !== undefined && stepBlocks(flow.step).some((b) => b.group === group) && stepGroups(flow.step).length) {
      /* A submit in a group gave the same step: its form shows the messages and keeps the focus. */
      this.messageGroup = group;
      this.focusSection = `group:${group}`;
    } else if (group !== undefined && !hasErrors(flow)) {
      /* The group of the submit is gone, for example after the last consent was revoked. */
      this.focusAfterRender = 'step';
    } else if (hasErrors(flow)) {
      this.focusAfterRender = 'error';
    }
    if (sameStep && hasErrors(flow)) {
      /* The same step with an error, for example an incorrect password: the person types the password again. */
      this.clearPasswords = true;
      this.revealed = new Set();
    }
  }

  private async loadTheme(flow: Pick<Flow, 'client_id'>): Promise<void> {
    if (this.noTheme || this.theme) {
      return;
    }
    const clientId = flow.client_id ?? this.clientId ?? '';
    if (this.themeLoadedFor === clientId) {
      return;
    }
    this.themeLoadedFor = clientId;
    try {
      this.theme = await this.client.theme(clientId || undefined);
    } catch {
      /* The theme is optional. The default tokens apply. */
    }
  }

  private complete(flow: Flow): void {
    this.status = 'complete';
    this.focusAfterRender = 'title';
    this.abortConditional();
    const result = flow.result ?? null;
    const proceed = this.emit<FlowCompleteDetail>('oathid-complete', { flow, result }, true);
    const target = this.redirectTarget(result);
    if (proceed && !this.noRedirect && target) {
      globalThis.location?.assign(target);
    }
  }

  protected redirectTarget(result: FlowResult | null): string | undefined {
    if (!result || result.type === 'authorization_code') {
      return undefined;
    }
    return safeRedirect(result.redirect_to as string | undefined);
  }

  private end(textKey: string, traceId?: string): void {
    this.abortConditional();
    this.status = 'ended';
    this.endedText = textKey;
    this.banner = traceId ? { text: '', traceId } : null;
    this.focusAfterRender = 'title';
  }

  protected handleError(error: unknown, duringLoad = false): void {
    if (error instanceof OathIDError && (error.code === 'client_id_required' || error.code === 'flow_start_refused')) {
      this.end('error.flow_missing');
      return;
    }
    if (error instanceof FlowExpiredError) {
      this.end('error.flow_expired', error.traceId);
      return;
    }
    if (error instanceof StepMismatchError) {
      void this.load();
      return;
    }
    if (error instanceof EmailCodeLockedError) {
      /* The lock applies only to email codes. Offer the passkey sign-in and the recovery as next actions. */
      const offerPasskey = this.passkeySupported && !this.hasPasskeyGet() && !!this.knownClientId();
      const recovery = !!this.recoveryTarget();
      this.banner = {
        text: this.passkeySupported
          ? this.t({ key: 'error.email_code_locked', text: error.title || this.t('error.email_code_locked') })
          : /* The text of the server tells the person to use a passkey. This browser cannot use passkeys. */
            this.t(recovery ? 'error.email_code_locked.no_passkey' : 'error.email_code_locked.wait'),
        ...(error.traceId ? { traceId: error.traceId } : {}),
        ...(offerPasskey ? { action: 'passkey' as const } : {}),
        ...(recovery ? { recovery: true } : {}),
      };
      return;
    }
    if (error instanceof RateLimitedError) {
      this.banner = {
        text:
          error.retryAfter !== undefined
            ? this.t(pluralKey('error.rate_limited.seconds', error.retryAfter, this.pageLang()), {
                seconds: formatNumber(error.retryAfter, this.pageLang()),
              })
            : this.t('error.rate_limited'),
        ...(error.traceId ? { traceId: error.traceId } : {}),
      };
      if (duringLoad) {
        this.status = 'ended';
        this.endedText = '';
      }
      return;
    }
    if (error instanceof NetworkError) {
      if (duringLoad) {
        this.end('error.network');
      } else {
        this.banner = { text: this.t('error.network') };
      }
      return;
    }
    if (error instanceof PasskeyError) {
      if (error.code !== 'passkey_aborted') {
        this.banner = { text: this.t(`error.${error.code}`) };
      }
      return;
    }
    if (error instanceof ProblemError) {
      if (duringLoad || error.status === 404) {
        this.end(error.status === 404 ? 'error.flow_not_found' : 'error.unknown', error.traceId);
        return;
      }
      this.banner = {
        text: this.t({ key: `error.${error.code}`, text: error.title || this.t('error.unknown') }),
        ...(error.traceId ? { traceId: error.traceId } : {}),
      };
      return;
    }
    if (duringLoad) {
      this.end('error.unknown');
    } else {
      this.banner = { text: this.t('error.unknown') };
    }
  }

  /**
   * Send values for the current step. In a step with groups, `group` names the group of
   * the form: that form shows the messages of the result.
   */
  async submitValues(values: Record<string, unknown>, group?: string): Promise<void> {
    const flow = this.flow;
    if (!flow?.step || this.busy) {
      return;
    }
    this.submitGroup = group;
    this.messageGroup = group;
    this.busy = true;
    this.banner = null;
    this.notice = '';
    this.abortConditional();
    try {
      const next = await this.client.submit(flow, values);
      this.handleFlow(next);
      this.openConnection(flow.step.name, next);
    } catch (error) {
      /* A reload after an error (for example step_mismatch) is not the result of this submit. */
      this.submitGroup = undefined;
      this.handleError(error);
    } finally {
      this.busy = false;
    }
  }

  /**
   * Open the start URL of the step `connection` in the same window, if the submit of the
   * step `identifier` gave that step (see `connectionAutoOpenUrl`). The screen also shows
   * the link of the connection. Thus the person can select it if the browser does not
   * open the URL.
   */
  protected openConnection(submittedStep: string, next: Flow): void {
    /* A screen that is not on the page opens no URL. */
    const url = this.noRedirect || !this.isConnected ? undefined : connectionAutoOpenUrl(submittedStep, next);
    if (url) {
      globalThis.location?.assign(url);
    }
  }

  /*
   * Hide each password of the form before a submit. A password manager then sees a password
   * field, and a failed submit does not show the password.
   */
  private hidePasswords(form: HTMLFormElement): void {
    if (!this.revealed.size) {
      return;
    }
    for (const input of Array.from(form.querySelectorAll<HTMLInputElement>('input'))) {
      if (this.revealed.has(input.id)) {
        input.type = 'password';
      }
    }
    this.revealed = new Set();
  }

  private onSubmit(event: SubmitEvent): void {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    if (!this.flow?.step || this.busy) {
      return;
    }
    this.hidePasswords(form);
    void this.submitValues(collectValues(this.flow.step, form, event.submitter));
  }

  private onGroupSubmit(event: SubmitEvent, group: string): void {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    if (!this.flow?.step || this.busy) {
      return;
    }
    this.hidePasswords(form);
    void this.submitValues(collectValues(this.flow.step, form, event.submitter, group), group);
  }

  protected async onPasskey(node: PasskeyNode): Promise<void> {
    if (this.busy || this.passkeyBusy || !this.flow?.step) {
      return;
    }
    this.passkeyBusy = true;
    this.banner = null;
    this.abortConditional();
    const step = this.flow.step;
    if (stepGroups(step).length) {
      this.messageGroup = nodeGroup(node);
    }
    try {
      const credential = await runPasskeyNode(node);
      this.passkeyBusy = false;
      const group = stepGroups(step).length ? nodeGroup(node) : undefined;
      await this.submitValues({ ...hiddenValues(step, group), [node.name]: credential }, group);
    } catch (error) {
      this.handleError(error);
    } finally {
      this.passkeyBusy = false;
      this.requestUpdate();
    }
  }

  /** Show or hide the value of a password field. The control keeps the focus. */
  protected toggleReveal(id: string): void {
    const next = new Set(this.revealed);
    if (!next.delete(id)) {
      next.add(id);
    }
    this.revealed = next;
  }

  /** Copy a text to the clipboard, and announce the result in the live region. */
  protected async copyText(text: string): Promise<void> {
    this.notice = '';
    try {
      await globalThis.navigator.clipboard.writeText(text);
      this.notice = this.t('status.copied');
    } catch {
      this.banner = { text: this.t('error.copy_failed') };
    }
  }

  /* Return true if the current step has a passkey sign-in (a passkey node with the ceremony get). */
  private hasPasskeyGet(): boolean {
    return ((this.flow?.step?.nodes ?? []).filter(isKnownNode) as FlowNode[]).some(
      (n) => n.type === 'passkey' && passkeyCeremony(n as PasskeyNode) === 'get',
    );
  }

  private conditionalNode(): PasskeyNode | undefined {
    const nodes = (this.flow?.step?.nodes ?? []).filter(isKnownNode) as FlowNode[];
    return nodes.find(
      (n): n is PasskeyNode => n.type === 'passkey' && n.mediation === 'conditional' && passkeyCeremony(n) === 'get',
    );
  }

  private async armConditional(): Promise<void> {
    if (this.status !== 'ready' || this.busy || this.passkeyBusy || !this.passkeySupported || !this.flow?.step) {
      return;
    }
    const node = this.conditionalNode();
    if (!node) {
      return;
    }
    const options = node.options as PasskeyRequestOptionsJSON;
    const key = `${this.flow.id}:${this.flow.step.name}:${options.challenge}`;
    if (this.conditional?.key === key) {
      return;
    }
    this.abortConditional();
    const controller = new AbortController();
    this.conditional = { key, controller };
    if (!(await isConditionalMediationAvailable()) || controller.signal.aborted) {
      return;
    }
    const step = this.flow.step;
    try {
      const credential = await getPasskey(options, { mediation: 'conditional', signal: controller.signal });
      if (this.conditional?.controller === controller) {
        this.conditional = undefined;
        await this.submitValues({ ...hiddenValues(step), [node.name]: credential });
      }
    } catch (error) {
      if (this.conditional?.controller === controller) {
        this.conditional = undefined;
      }
      const code = (error as PasskeyError).code;
      if (code !== 'passkey_aborted' && code !== 'passkey_cancelled' && code !== 'passkey_unsupported') {
        this.handleError(error);
      }
    }
  }

  private abortConditional(): void {
    if (this.conditional) {
      const { controller } = this.conditional;
      this.conditional = undefined;
      controller.abort();
    }
  }

  protected applyFocus(): void {
    const section = this.focusSection;
    if (section !== undefined) {
      this.focusSection = undefined;
      this.focusAfterRender = undefined;
      const block = Array.from(this.querySelectorAll<HTMLElement>('[data-section]')).find((b) => b.dataset.section === section);
      const invalid = block?.querySelector<HTMLElement>('input[aria-invalid="true"]');
      const heading = block?.querySelector<HTMLElement>('h2, h3');
      /* Without a heading, the focus goes to the first message or the first control of the block. */
      const fallback = block?.querySelector<HTMLElement>('[role="status"], [role="alert"]');
      if (fallback && !heading && !fallback.hasAttribute('tabindex')) {
        fallback.tabIndex = -1;
      }
      const target = invalid ?? heading ?? fallback ?? this.querySelector<HTMLElement>('.oathid-title');
      target?.focus();
      return;
    }
    const target = this.focusAfterRender;
    if (!target) {
      return;
    }
    this.focusAfterRender = undefined;
    let element: HTMLElement | null = null;
    /* At each change of step, the focus moves to the heading of the step (record 0020). */
    if (target === 'error') {
      element = this.querySelector<HTMLElement>('input[aria-invalid="true"]');
    }
    element ??= this.querySelector<HTMLElement>('.oathid-title');
    element?.focus();
  }

  private emit<T>(type: string, detail: T, cancelable = false): boolean {
    return this.dispatchEvent(new CustomEvent<T>(type, { detail, bubbles: true, composed: true, cancelable }));
  }

  /** The label key of the title. The `consent` step has its own title. */
  protected titleKey(): string {
    if (this.status === 'ready' && this.flow?.step?.name === 'consent') {
      return 'title.consent';
    }
    return `title.${this.flow?.type ?? this.flowType ?? 'flow'}`;
  }

  /**
   * The link to the account recovery, or undefined. Only a `sign_in` flow offers the
   * recovery, and only if the `recovery-href` attribute is set.
   */
  protected recoveryTarget(): string | undefined {
    return (this.flow?.type ?? this.flowType) === 'sign_in' ? this.recoveryUrl() : undefined;
  }

  /**
   * The link to the account recovery for each flow type, or undefined. The `password` step
   * shows it as "Forgot your password?", also in a `step_up` or `settings` flow. The link
   * must have the `recovery-href` attribute and a client.
   */
  protected recoveryUrl(): string | undefined {
    /* The recovery needs a client: without it, the recovery screen cannot start a flow. */
    const clientId = this.knownClientId();
    if (!this.recoveryHref || !clientId) {
      return undefined;
    }
    /* The server is the authority for the locale. Only a test locale of the page stays. */
    const flowLocale = typeof this.flow?.locale === 'string' ? this.flow.locale : '';
    return recoveryLink(this.recoveryHref, {
      client_id: clientId,
      return_to: this.flow?.return_to ?? this.returnTo,
      locale: isTestLocale(this.locale) ? this.locale : flowLocale || this.locale,
    });
  }

  private renderRecoveryLink(variant: 'button' | 'text'): TemplateResult | typeof nothing {
    const target = this.recoveryTarget();
    if (!target) {
      return nothing;
    }
    if (variant === 'button') {
      return html`<a class="oathid-button oathid-button-secondary" data-action="recovery" href=${target}>
        ${this.t('link.recovery')}
      </a>`;
    }
    return html`<p class="oathid-alt-action">
      <a data-action="recovery" href=${target}>${this.t('link.recovery')}</a>
    </p>`;
  }

  protected renderBanner(): TemplateResult | typeof nothing {
    const banner = this.banner;
    if (!banner?.text) {
      return nothing;
    }
    const action =
      banner.action === 'passkey'
        ? html`<button
            type="button"
            class="oathid-button oathid-button-primary"
            @click=${() => void this.startAgain({ banner: { text: banner.text } })}
          >
            ${this.t('button.passkey')}
          </button>`
        : nothing;
    const recovery = banner.recovery ? this.renderRecoveryLink('button') : nothing;
    return html`<p class="oathid-message oathid-message-error" role="alert">${banner.text}</p>${action}${recovery}`;
  }

  protected renderTrace(): TemplateResult | typeof nothing {
    const traceId = this.banner?.traceId;
    return traceId
      ? html`<p class="oathid-trace">${this.t('label.trace_id')}: <span translate="no">${traceId}</span></p>`
      : nothing;
  }

  private renderLogo(): TemplateResult | typeof nothing {
    const url = safeRedirect(this.theme?.logo_url ?? undefined);
    if (url) {
      const alt = typeof this.theme?.logo_alt === 'string' ? this.theme.logo_alt : (this.theme?.name ?? '');
      return html`<img class="oathid-logo" src=${url} alt=${alt} />`;
    }
    const logo = this.logo ? safeRedirect(this.logo) : undefined;
    if (!logo) {
      return nothing;
    }
    const dark = this.logoDark ? safeRedirect(this.logoDark) : undefined;
    return html`<picture>
      ${dark ? html`<source srcset=${dark} media="(prefers-color-scheme: dark)" />` : nothing}
      <img class="oathid-logo" src=${logo} alt=${this.logoAlt} width="198" height="64" />
    </picture>`;
  }

  private renderLegal(): TemplateResult | typeof nothing {
    const links = (this.theme?.legal_links ?? []).filter((l) => safeRedirect(l.url));
    if (!links.length) {
      return nothing;
    }
    return html`<nav aria-label=${this.t('label.legal_links')}>
      <ul class="oathid-legal">
        ${links.map((l) => {
          const label = l.label ?? (l.key ? { key: l.key, text: l.text ?? l.url } : undefined);
          return html`<li><a href=${safeRedirect(l.url)!}>${label ? this.t(label) : l.text ?? l.url}</a></li>`;
        })}
      </ul>
    </nav>`;
  }

  /**
   * Each end state gives at least one next action (product qualities, "No dead ends").
   * A state that is not permanent (a network error, an unknown problem or a rate limit)
   * gives "Try again": it reads the same flow again, or it starts a new flow again if the
   * start did not complete. If a client is known, "Start again" starts a new flow. Else
   * "Back" goes back to the app. If no other action is possible, "Try again" loads the page
   * again. A failed `sign_in` flow also offers the recovery. A flow type that only the
   * server starts (`logout`) does not offer "Start again".
   */
  protected renderEndActions(): TemplateResult[] {
    const actions: TemplateResult[] = [];
    const variant = () => (actions.length ? 'oathid-button oathid-button-secondary' : 'oathid-button oathid-button-primary');
    const tryAgain = (action: () => void) =>
      html`<button type="button" class=${variant()} data-action="try_again" @click=${action}>
        ${this.t('button.try_again')}
      </button>`;
    if (this.flowId && RETRYABLE_END_TEXTS.has(this.endedText)) {
      actions.push(tryAgain(() => void (this.startFailed ? this.startAgain() : this.load())));
    }
    if (this.knownClientId() && this.canStartFlow()) {
      actions.push(
        html`<button type="button" class=${variant()} data-action="start_again" @click=${() => void this.startAgain()}>
          ${this.t(this.endedText === LINK_EXPIRED_TEXT ? 'button.sign_in' : 'button.start_again')}
        </button>`,
      );
    } else if ((globalThis.history?.length ?? 0) > 1) {
      actions.push(
        html`<button type="button" class=${variant()} data-action="back" @click=${() => globalThis.history.back()}>
          ${this.t('button.back')}
        </button>`,
      );
    }
    if (!actions.length) {
      actions.push(tryAgain(() => globalThis.location?.reload()));
    }
    if (RECOVERY_END_TEXTS.has(this.endedText)) {
      const recovery = this.renderRecoveryLink('button');
      if (recovery !== nothing) {
        actions.push(recovery as TemplateResult);
      }
    }
    return actions;
  }

  /**
   * The label key of the text of an end state. A flow type can have its own text, for
   * example `error.logout.flow_expired` in place of `error.flow_expired`.
   */
  protected endTextKey(key: string): string {
    const own = key.replace(/^error\./, `error.${this.flow?.type ?? this.flowType}.`);
    return own !== key && this.hasText(own) ? own : key;
  }

  /**
   * The label key of a text of the UI for the flow type. It is the key with the flow type
   * after its first part, if a text exists for that key. Else it is the key. For example, a
   * `recovery` flow gives `info.recovery.passkey_unsupported` for `info.passkey_unsupported`.
   * A theme text for the key goes before a default text for the key of the flow type.
   */
  protected flowTextKey(key: string): string {
    const own = key.replace(/^([^.]+)\./, `$1.${this.flow?.type ?? this.flowType}.`);
    if (own === key || !this.hasText(own)) {
      return key;
    }
    return this.hasThemeText(key) && !this.hasThemeText(own) ? key : own;
  }

  /**
   * The step as the screen shows it. In a browser without WebAuthn, a step that only makes
   * a passkey (for example `passkey_enroll`) shows no offer of a passkey. It tells that this
   * browser cannot use passkeys, and its button `skip` becomes "Continue".
   */
  protected displayStep(step: Step): Step {
    if (this.passkeySupported || !isPasskeyCreationStep(step)) {
      return step;
    }
    const key = this.flowTextKey('info.passkey_unsupported');
    return withoutPasskeyCreation(step, {
      key,
      text: DEFAULT_TEXTS[key] ?? DEFAULT_TEXTS['info.passkey_unsupported']!,
      type: 'info',
    });
  }

  protected renderBody(): TemplateResult {
    const t = this.t;
    switch (this.status) {
      case 'loading':
        return html`<p class="oathid-text" role="status">${t('status.loading')}</p>`;
      case 'ended':
        return html`
          ${this.endedText
            ? html`<p class="oathid-message oathid-message-error" role="alert">${t(this.endTextKey(this.endedText))}</p>`
            : nothing}
          ${this.renderBanner()} ${this.renderTrace()}
          <div class="oathid-actions">${this.renderEndActions()}</div>
        `;
      case 'complete': {
        const target = this.redirectTarget(this.flow?.result ?? null);
        return html`
          <p class="oathid-message oathid-message-success" role="status">
            ${t(this.completeTextKey(this.flow?.result ?? null))}
            ${target && !this.noRedirect ? html` ${t('status.redirect')}` : nothing}
          </p>
          ${target
            ? html`<div class="oathid-actions">
                <a class="oathid-button oathid-button-primary" href=${target}>${t('button.continue')}</a>
              </div>`
            : nothing}
        `;
      }
      default:
        return this.renderStep(this.displayStep(this.flow!.step!));
    }
  }

  /** The render context of the generic renderer. */
  protected renderContext(): RenderContext {
    return {
      idPrefix: this.idPrefix,
      t: this.t,
      busy: this.busy,
      passkeySupported: this.passkeySupported,
      onPasskey: (node) => void this.onPasskey(node),
      onCopy: (text) => void this.copyText(text),
      revealed: this.revealed,
      onReveal: (id) => this.toggleReveal(id),
    };
  }

  /** Render the current step with the generic renderer. A step with groups has one form for each group. */
  protected renderStep(step: Step): TemplateResult {
    const t = this.t;
    if (stepGroups(step).length) {
      return this.renderBlocks(step, stepBlocks(step));
    }
    return html`
      <div class="oathid-messages">${this.renderBanner()}${renderStepMessages(step.messages, t)}</div>
      ${this.renderTrace()}
      <form novalidate data-step=${step.name} aria-busy=${this.busy ? 'true' : 'false'} @submit=${this.onSubmit}>
        ${renderNodes(step, this.renderContext())}
      </form>
      ${this.renderStepRecovery(step)}
      <p class="oathid-visually-hidden" role="status">${this.busy ? t('status.busy') : this.notice}</p>
    `;
  }

  /*
   * The recovery link below the form of a step. A banner with the recovery or a step after the sign-in has none.
   * The `password` step has the link "Forgot your password?" in place of the general link.
   */
  private renderStepRecovery(step: Step): TemplateResult | typeof nothing {
    if (this.banner?.recovery) {
      return nothing;
    }
    if (step.name === PASSWORD_STEP) {
      const target = this.recoveryUrl();
      return target
        ? html`<p class="oathid-alt-action">
            <a data-action="forgot_password" href=${target}>${this.t('link.forgot_password')}</a>
          </p>`
        : nothing;
    }
    return SIGNED_IN_STEPS.has(step.name) ? nothing : this.renderRecoveryLink('text');
  }

  /** Render the blocks of a step with groups, each with its own form. */
  protected renderBlocks(step: Step, blocks: StepBlock[]): TemplateResult {
    const t = this.t;
    const top = this.messageGroup === undefined || !blocks.some((b) => b.group === this.messageGroup);
    return html`
      ${top
        ? html`<div class="oathid-messages">${this.renderBanner()}${renderStepMessages(step.messages, t)}</div>
            ${this.renderTrace()}`
        : nothing}
      ${blocks.map((block) => this.renderBlock(step, block))} ${this.renderStepRecovery(step)}
      <p class="oathid-visually-hidden" role="status">${this.busy ? t('status.busy') : this.notice}</p>
    `;
  }

  /** Render the messages of the step in the block of the last submit. */
  protected renderBlockMessages(step: Step, block: StepBlock): TemplateResult | typeof nothing {
    if (this.messageGroup !== block.group) {
      return nothing;
    }
    return html`<div class="oathid-messages">${this.renderBanner()}${renderStepMessages(step.messages, this.t)}</div>
      ${this.renderTrace()}`;
  }

  /** Render the form of one block. */
  protected renderBlockForm(step: Step, block: StepBlock): TemplateResult {
    return html`<form
      novalidate
      data-step=${step.name}
      data-group=${block.group}
      aria-busy=${this.busy && this.messageGroup === block.group ? 'true' : 'false'}
      @submit=${(e: SubmitEvent) => this.onGroupSubmit(e, block.group)}
    >
      ${renderNodes({ ...step, nodes: block.nodes }, { ...this.renderContext(), stepNodes: step.nodes })}
    </form>`;
  }

  /** Render one block of a step with groups. A subclass can add a heading. */
  protected renderBlock(step: Step, block: StepBlock): TemplateResult {
    return html`<div class="oathid-group" data-section=${`group:${block.group}`}>
      ${this.renderBlockMessages(step, block)} ${this.renderBlockForm(step, block)}
    </div>`;
  }

  /**
   * The label key of the text of a result: the first key that exists of
   * `status.complete.<flow type>.<result type>`, `status.complete.<result type>` and
   * `status.complete.default`.
   */
  protected completeTextKey(result: FlowResult | null): string {
    return resultTextKey(this.flow?.type ?? this.flowType, result, (key) => this.hasText(key));
  }

  /**
   * Return true if a text exists for a key: a default text, or a text of the theme for all
   * languages or for the language of the page (the same overrides as the translator).
   */
  protected hasText(key: string): boolean {
    return key in DEFAULT_TEXTS || this.hasThemeText(key);
  }

  /** Return true if the theme has a text for a key, for all languages or for the language of the page. */
  protected hasThemeText(key: string): boolean {
    const texts = this.theme?.texts;
    if (!texts) {
      return false;
    }
    if (typeof texts[key] === 'string') {
      return true;
    }
    const lang = this.pageLang().toLowerCase();
    return [lang.split('-')[0] ?? lang, lang].some((code) => {
      const forLang = texts[code];
      return typeof forLang === 'object' && forLang !== null && typeof forLang[key] === 'string';
    });
  }

  protected override render(): TemplateResult {
    return html`<div class="oathid-card">
      ${this.renderLogo()}
      <h1 class="oathid-title" tabindex="-1">${this.t(this.titleKey())}</h1>
      ${this.renderBody()} ${this.renderLegal()}
    </div>`;
  }
}

/** `<oathid-sign-in>`: the sign-in screen. The `sign_in` flow also does registration. */
export class OathIDSignInElement extends OathIDFlowElement {
  constructor() {
    super();
    this.flowType = 'sign_in';
  }
}

/** `<oathid-registration>`: the registration screen. */
export class OathIDRegistrationElement extends OathIDFlowElement {
  constructor() {
    super();
    this.flowType = 'registration';
  }
}

/** `<oathid-verification>`: the verification screen for an email address or a phone number. */
export class OathIDVerificationElement extends OathIDFlowElement {
  constructor() {
    super();
    this.flowType = 'verification';
  }
}

/**
 * `<oathid-recovery>`: the account recovery screen. The `recovery` flow asks for the
 * identifier, then an email code or a recovery code, then it offers a new passkey.
 */
export class OathIDRecoveryElement extends OathIDFlowElement {
  constructor() {
    super();
    this.flowType = 'recovery';
  }
}

/**
 * `<oathid-step-up>`: the step-up screen. A person with a session confirms that it is
 * them again with a second factor, for example before a sensitive action. For a recent
 * sign-in only, the step `step_up` can also have a "Continue with {name}" link for each
 * OIDC connection of the identity. After the provider, OathID sends the browser back to
 * this screen (`/step-up?flow=`), and the screen continues the flow.
 */
export class OathIDStepUpElement extends OathIDFlowElement {
  constructor() {
    super();
    this.flowType = 'step_up';
  }
}
