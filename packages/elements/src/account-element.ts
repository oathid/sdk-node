import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { ProblemError, ReauthenticationRequiredError, hasErrors, type ButtonNode, type Flow, type FlowNode, type SessionItem, type Step, type UnknownNode } from '@oathid/flow';
import { OathIDFlowElement } from './flow-element';
import { DEFAULT_TEXTS, isTestLocale } from './i18n';
import { stepBlocks, type StepBlock } from './render';

interface SectionMessage {
  text: string;
  kind: 'status' | 'alert';
}

/** The detail of the `oathid-sign-in-required` event. */
export interface SignInRequiredDetail {
  /** The URL of the sign-in page, with `client_id` and the `return_to` of the account page. */
  url: string;
}

/** The names of the main step of the settings flow. `overview` is the name of the first proposal. */
export const SETTINGS_STEPS: readonly string[] = ['settings', 'overview'];

/*
 * Buttons that act on one item of a list, for example "Remove" for one passkey. They send
 * only their value. The attribute `variant` of the node replaces this default.
 */
const ITEM_ACTIONS = new Set(['remove_credential', 'revoke_consent']);

const SESSIONS_SECTION = 'sessions';
/* The default and the maximum page size of GET /v1/sessions. */
const DEFAULT_PAGE = 50;
const MAX_PAGE = 200;
const EXPORT_SECTION = 'export';

/* The query marker of the return from the step_up flow of an export. */
const EXPORT_MARKER = 'export';

/* Save a file through a temporary download link. */
function saveFile(host: HTMLElement, data: Blob, filename: string): void {
  const url = URL.createObjectURL(data);
  const link = host.ownerDocument.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  host.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
];

/**
 * Find a short name of the browser and the operating system in a user agent string.
 * The server does not parse the user agent. If the function finds no name, it returns
 * undefined for that part.
 */
export function describeUserAgent(userAgent: string | null | undefined): { browser?: string; os?: string } {
  const ua = typeof userAgent === 'string' ? userAgent : '';
  const browsers: Array<[RegExp, string]> = [
    [/Edg(?:e|A|iOS)?\//, 'Edge'],
    [/OPR\/|Opera/, 'Opera'],
    [/Firefox\/|FxiOS\//, 'Firefox'],
    [/Chrome\/|CriOS\//, 'Chrome'],
    [/Safari\//, 'Safari'],
  ];
  const systems: Array<[RegExp, string]> = [
    [/iPhone|iPad|iPod/, 'iOS'],
    [/Android/, 'Android'],
    [/Windows/, 'Windows'],
    [/Mac OS X|Macintosh/, 'macOS'],
    [/CrOS/, 'ChromeOS'],
    [/Linux/, 'Linux'],
  ];
  const browser = browsers.find(([re]) => re.test(ua))?.[1];
  const os = systems.find(([re]) => re.test(ua))?.[1];
  return { ...(browser ? { browser } : {}), ...(os ? { os } : {}) };
}

/**
 * `<oathid-account>`: the account page. It uses the `settings` flow and the session endpoints.
 *
 * The step `settings` has nodes with a `group`. The generic renderer gives one form for
 * each group. This component puts each form into a section with an `h2`. It adds the
 * sessions section (`GET /v1/sessions`) and a link to the data export
 * (`GET /v1/session/export`). The other steps of the flow, for example the TOTP
 * enrollment, show as on the other screens.
 *
 * Each session that is not the current session has a "Revoke" button. The current
 * session has a "Sign out" button (`DELETE /v1/session`).
 *
 * Without a session, the server returns 401. The page then goes to the sign-in page
 * (attribute `sign-in-url`, default `/sign-in`) with `client_id` and the `return_to` of
 * the account page. Cancel the `oathid-sign-in-required` event to stop that redirect.
 */
export class OathIDAccountElement extends OathIDFlowElement {
  static override properties = {
    ...OathIDFlowElement.properties,
    signInUrl: { type: String, attribute: 'sign-in-url' },
    stepUpUrl: { type: String, attribute: 'step-up-url' },
    exportMessage: { state: true },
    exportBusy: { state: true },
    sessions: { state: true },
    sessionsCursor: { state: true },
    sessionsState: { state: true },
    sessionsMessage: { state: true },
    sessionAction: { state: true },
    sectionNotice: { state: true },
    signInHref: { state: true },
    signedOut: { state: true },
  };

  /** The path of the sign-in page. */
  signInUrl = '/sign-in';
  /** The path of the screen of a `step_up` flow. The page adds `?flow={id}`. */
  stepUpUrl = '/step-up';
  protected exportMessage: SectionMessage | null = null;
  protected exportBusy = false;
  private exportChecked = false;
  protected sessions: SessionItem[] = [];
  protected sessionsCursor: string | null = null;
  protected sessionsState: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  protected sessionsMessage: SectionMessage | null = null;
  /** The ID of the session of a revoke in progress. */
  protected sessionAction: string | null = null;
  /** A status text for the section of the last submit, if the server sent no message. */
  protected sectionNotice = '';
  /** The sign-in URL, when the server returned 401 or after the sign-out. */
  protected signInHref = '';
  protected signedOut = false;

  private sessionsSeq = 0;

  constructor() {
    super();
    this.flowType = 'settings';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.classList.add('oathid-account');
  }

  protected override titleKey(): string {
    return this.status === 'complete' && this.flow?.result?.type === 'signed_out' ? 'title.account.deleted' : 'title.account';
  }

  private isSettingsStep(step: Step | null | undefined): step is Step {
    return !!step && SETTINGS_STEPS.includes(step.name);
  }

  protected override handleFlow(flow: Flow): void {
    super.handleFlow(flow);
    const step = flow.step;
    this.sectionNotice = '';
    if (this.status !== 'ready' || !this.isSettingsStep(step)) {
      return;
    }
    if (this.sessionsState === 'idle') {
      void this.loadSessions();
    }
    if (!this.exportChecked) {
      this.exportChecked = true;
      this.resumeExport();
    }
    if (this.messageGroup !== undefined && !hasErrors(flow) && !step.messages?.length) {
      this.sectionNotice = this.t('status.account.saved');
    }
  }

  protected override handleError(error: unknown, duringLoad = false): void {
    if (error instanceof ProblemError && error.status === 401) {
      this.requireSignIn();
      return;
    }
    if (error instanceof ReauthenticationRequiredError) {
      /* The contract puts the recent sign-in into the flow (a step_up step). This is the fallback for a 403. */
      void this.startStepUp(error.maxAge, false).then((started) => {
        if (!started) {
          super.handleError(error, duringLoad);
        }
      });
      return;
    }
    super.handleError(error, duringLoad);
  }

  /** The URL of the sign-in page, with the client ID and the URL of this page as `return_to`. */
  protected signInTarget(): string {
    const here = new URL(globalThis.location.href);
    here.searchParams.delete('flow');
    const clientId = this.knownClientId();
    if (clientId && !here.searchParams.has('client_id')) {
      here.searchParams.set('client_id', clientId);
    }
    const target = new URL(this.signInUrl || '/sign-in', here);
    if (clientId) {
      target.searchParams.set('client_id', clientId);
    }
    target.searchParams.set('return_to', here.href);
    const locale = here.searchParams.get('locale');
    if (locale) {
      target.searchParams.set('locale', locale);
    }
    return target.href;
  }

  private requireSignIn(): void {
    this.signInHref = this.signInTarget();
    this.status = 'ended';
    this.focusAfterRender = 'title';
    const proceed = this.dispatchEvent(
      new CustomEvent<SignInRequiredDetail>('oathid-sign-in-required', {
        detail: { url: this.signInHref },
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    if (proceed && !this.noRedirect) {
      globalThis.location?.assign(this.signInHref);
    }
  }

  private showSignedOut(): void {
    this.signedOut = true;
    this.signInHref = this.signInTarget();
    this.status = 'ended';
    this.focusAfterRender = 'title';
  }

  /*
   * After the step_up flow of an export, the URL has the marker `export=1`. Remove it, and
   * send the export request again.
   */
  private resumeExport(): void {
    const location = globalThis.location;
    if (!location?.href) {
      return;
    }
    const url = new URL(location.href);
    if (url.searchParams.get(EXPORT_MARKER) !== '1') {
      return;
    }
    url.searchParams.delete(EXPORT_MARKER);
    globalThis.history?.replaceState(globalThis.history.state, '', url);
    void this.downloadData(true);
  }

  /** Download the data of the account. Without a recent sign-in, start a `step_up` flow first. */
  async downloadData(afterStepUp = false): Promise<void> {
    if (this.exportBusy) {
      return;
    }
    this.exportBusy = true;
    this.exportMessage = null;
    try {
      const { data, filename } = await this.client.exportData();
      saveFile(this, data, filename);
      this.exportMessage = { kind: 'status', text: this.t('status.account.export') };
    } catch (error) {
      if (error instanceof ProblemError && error.status === 401) {
        this.requireSignIn();
        return;
      }
      if (error instanceof ReauthenticationRequiredError && !afterStepUp && (await this.startStepUp(error.maxAge, true))) {
        /* The page goes to the step_up flow. The button stays busy. */
        return;
      }
      this.exportMessage = { kind: 'alert', text: this.t('error.account.export') };
    }
    this.exportBusy = false;
  }

  /**
   * Start a `step_up` flow that returns to this page, with the export marker if `forExport`.
   * Returns true if the page goes to the flow.
   */
  private async startStepUp(maxAge: number | undefined, forExport: boolean): Promise<boolean> {
    const clientId = this.knownClientId();
    if (!clientId) {
      return false;
    }
    const back = new URL(globalThis.location.href);
    back.searchParams.delete('flow');
    back.searchParams.set('client_id', clientId);
    if (forExport) {
      back.searchParams.set(EXPORT_MARKER, '1');
    }
    try {
      const flow = await this.client.start({
        type: 'step_up',
        client_id: clientId,
        return_to: back.href,
        ...(maxAge !== undefined ? { max_age: maxAge } : {}),
        ...(this.locale ? { locale: this.locale } : {}),
      });
      const target = new URL(this.stepUpUrl || '/step-up', back);
      target.searchParams.set('flow', flow.id);
      target.searchParams.set('client_id', clientId);
      if (this.locale) {
        target.searchParams.set('locale', this.locale);
      }
      globalThis.location.assign(target.href);
      return true;
    } catch (error) {
      if (error instanceof ProblemError && error.status === 401) {
        this.requireSignIn();
        return true;
      }
      return false;
    }
  }

  /**
   * Read the first page of the sessions again, or the next page with `cursor`. With
   * `limit`, the first page has that number of items, for example all the loaded items.
   */
  async loadSessions(cursor?: string, limit?: number): Promise<void> {
    const seq = ++this.sessionsSeq;
    this.sessionsState = 'loading';
    try {
      const page = await this.client.listSessions({ ...(cursor ? { cursor } : {}), ...(limit ? { limit } : {}) });
      if (seq !== this.sessionsSeq) {
        return;
      }
      this.sessions = cursor ? [...this.sessions, ...page.data.filter((s) => !this.sessions.some((o) => o.id === s.id))] : page.data;
      this.sessionsCursor = page.next_cursor;
      this.sessionsState = 'ready';
    } catch (error) {
      if (seq !== this.sessionsSeq) {
        return;
      }
      if (error instanceof ProblemError && error.status === 401) {
        this.requireSignIn();
        return;
      }
      this.sessionsState = 'error';
      this.sessionsMessage = { kind: 'alert', text: this.t('error.sessions.load') };
    }
  }

  private async loadMoreSessions(): Promise<void> {
    if (!this.sessionsCursor || this.sessionsState === 'loading') {
      return;
    }
    this.sessionsMessage = null;
    await this.loadSessions(this.sessionsCursor);
    if (!this.sessionsCursor) {
      /* The "Show more" button is gone. Keep the focus in the section. */
      this.focusSection = SESSIONS_SECTION;
      this.requestUpdate();
    }
  }

  private async retrySessions(): Promise<void> {
    this.sessionsMessage = null;
    await this.loadSessions();
    this.focusSection = SESSIONS_SECTION;
    this.requestUpdate();
  }

  /** End a session. For the current session, sign out. */
  private async endSession(session: SessionItem): Promise<void> {
    if (this.sessionAction || this.busy) {
      return;
    }
    this.sessionAction = session.id;
    this.sessionsMessage = null;
    let message: SectionMessage;
    try {
      if (session.current) {
        await this.client.signOut();
        this.showSignedOut();
        return;
      }
      await this.client.revokeSession(session.id);
      message = { kind: 'status', text: this.t('status.session.revoked') };
    } catch (error) {
      if (error instanceof ProblemError && error.status === 401) {
        this.requireSignIn();
        return;
      }
      message =
        error instanceof ProblemError && error.status === 404
          ? { kind: 'status', text: this.t('status.session.not_found') }
          : { kind: 'alert', text: this.t('error.session.revoke') };
    } finally {
      this.sessionAction = null;
    }
    /* Read again all the items that the page showed, thus "Show more" stays in effect. */
    const loaded = this.sessions.length;
    await this.loadSessions(undefined, loaded > DEFAULT_PAGE ? Math.min(loaded, MAX_PAGE) : undefined);
    if (this.status !== 'ready') {
      return;
    }
    this.sessionsMessage = message;
    this.focusSection = SESSIONS_SECTION;
  }

  protected override renderBody(): TemplateResult {
    if (this.status === 'ended' && this.signInHref) {
      const t = this.t;
      return html`
        <p class="oathid-message ${this.signedOut ? 'oathid-message-success' : ''}" role="status">
          ${t(this.signedOut ? 'status.account.signed_out' : 'status.account.sign_in_required')}
        </p>
        <div class="oathid-actions">
          <a class="oathid-button oathid-button-primary" href=${this.signInHref}>${t('button.sign_in')}</a>
        </div>
      `;
    }
    return super.renderBody();
  }

  protected override renderStep(step: Step): TemplateResult {
    if (this.isSettingsStep(step) && !stepBlocks(step).some((b) => b.group)) {
      /* A settings step without groups: the generic form, then the sessions and the export. */
      return html`${super.renderStep(step)}${this.renderSessions()}${this.renderExport()}`;
    }
    return super.renderStep(step);
  }

  protected override renderBlocks(step: Step, blocks: StepBlock[]): TemplateResult {
    if (!this.isSettingsStep(step)) {
      return super.renderBlocks(step, blocks);
    }
    /* The sessions and the data export come before the deletion, else at the end of the groups. */
    const marked = blocks.map((block) => (block.group ? { ...block, nodes: block.nodes.map(itemAction) } : block));
    const deleteAt = marked.findIndex((b) => b.group === 'delete');
    const at = deleteAt >= 0 ? deleteAt : Math.max(0, marked.map((b) => !!b.group).lastIndexOf(true) + 1);
    const before = marked.slice(0, at);
    const after = marked.slice(at);
    const extra = { group: '\u0000extra', nodes: [] } as StepBlock;
    return super.renderBlocks(step, [...before, extra, ...after]);
  }

  protected override renderBlock(step: Step, block: StepBlock): TemplateResult {
    if (!this.isSettingsStep(step)) {
      return super.renderBlock(step, block);
    }
    if (block.group === '\u0000extra') {
      return html`${this.renderSessions()}${this.renderExport()}`;
    }
    if (!block.group) {
      /* The nodes without a group, for example the button "Done". */
      return html`<div class="oathid-section oathid-section-plain" data-section="group:">
        ${this.renderBlockMessages(step, block)} ${this.renderBlockForm(step, block)}
      </div>`;
    }
    const headingId = `${this.idPrefix}-section-${block.group.replace(/[^A-Za-z0-9_-]/g, '_')}`;
    const key = `title.account.${block.group}`;
    return html`<section class="oathid-section" data-section=${`group:${block.group}`} aria-labelledby=${headingId}>
      <h2 class="oathid-section-title" id=${headingId} tabindex="-1">${this.t({ key, text: DEFAULT_TEXTS[key] ?? block.group })}</h2>
      ${this.renderBlockMessages(step, block)}
      ${this.messageGroup === block.group && this.sectionNotice
        ? html`<p class="oathid-message oathid-message-success" role="status">${this.sectionNotice}</p>`
        : nothing}
      ${this.renderBlockForm(step, block)}
    </section>`;
  }

  private renderExport(): TemplateResult {
    const t = this.t;
    const headingId = `${this.idPrefix}-section-export`;
    const message = this.exportMessage;
    return html`<section class="oathid-section" data-section=${EXPORT_SECTION} aria-labelledby=${headingId}>
      <h2 class="oathid-section-title" id=${headingId} tabindex="-1">${t('title.account.export')}</h2>
      <p class="oathid-text">${t('info.account.export')}</p>
      <div class="oathid-messages">
        ${message
          ? html`<p class="oathid-message ${message.kind === 'alert' ? 'oathid-message-error' : 'oathid-message-success'}" role=${message.kind}>
              ${message.text}
            </p>`
          : nothing}
      </div>
      <button
        type="button"
        class="oathid-button oathid-button-secondary"
        aria-disabled=${this.exportBusy ? 'true' : 'false'}
        @click=${() => void this.downloadData()}
      >
        ${t('button.account.export')}
      </button>
    </section>`;
  }

  private renderSessions(): TemplateResult {
    const t = this.t;
    const headingId = `${this.idPrefix}-section-sessions`;
    const message = this.sessionsMessage;
    return html`<section class="oathid-section" data-section=${SESSIONS_SECTION} aria-labelledby=${headingId}>
      <h2 class="oathid-section-title" id=${headingId} tabindex="-1">${t('title.account.sessions')}</h2>
      <div class="oathid-messages">
        ${message
          ? html`<p
              class="oathid-message ${message.kind === 'alert' ? 'oathid-message-error' : 'oathid-message-success'}"
              role=${message.kind}
            >
              ${message.text}
            </p>`
          : nothing}
      </div>
      ${this.sessionsState === 'loading' && !this.sessions.length
        ? html`<p class="oathid-text" role="status">${t('status.sessions.loading')}</p>`
        : nothing}
      ${this.sessionsState === 'ready' && !this.sessions.length ? html`<p class="oathid-text">${t('text.sessions.empty')}</p>` : nothing}
      ${this.sessions.length
        ? html`<ul class="oathid-sessions" aria-labelledby=${headingId}>
            ${repeat(
              this.sessions,
              (s) => s.id,
              (s) => this.renderSession(s),
            )}
          </ul>`
        : nothing}
      ${this.sessionsState === 'error'
        ? html`<button type="button" class="oathid-button oathid-button-secondary" @click=${() => void this.retrySessions()}>
            ${t('button.try_again')}
          </button>`
        : nothing}
      ${this.sessionsCursor
        ? html`<button
            type="button"
            class="oathid-button oathid-button-secondary"
            aria-disabled=${this.sessionsState === 'loading' ? 'true' : 'false'}
            @click=${() => void this.loadMoreSessions()}
          >
            ${t('button.sessions.more')}
          </button>`
        : nothing}
    </section>`;
  }

  private renderSession(session: SessionItem): TemplateResult {
    const t = this.t;
    const id = `${this.idPrefix}-session-${session.id.replace(/[^A-Za-z0-9_-]/g, '_')}`;
    const device = session.device ?? {};
    const lines: TemplateResult[] = [];
    const methods = (Array.isArray(session.amr) ? session.amr : []).map((m) => (`amr.${m}` in DEFAULT_TEXTS ? t(`amr.${m}`) : m));
    if (methods.length) {
      lines.push(html`<p class="oathid-text">${t('label.session.methods', { methods: this.formatList(methods) })}</p>`);
    }
    if (session.authenticated_at) {
      lines.push(html`<p class="oathid-text">${t('label.session.signed_in', { time: this.formatDate(session.authenticated_at) })}</p>`);
    }
    if (typeof session.last_used_at === 'string' && session.last_used_at) {
      lines.push(html`<p class="oathid-text">${t('label.session.last_used', { time: this.formatRelative(session.last_used_at) })}</p>`);
    }
    if (typeof device.ip_address === 'string' && device.ip_address) {
      lines.push(html`<p class="oathid-text">${t('label.session.ip')}: <span translate="no">${device.ip_address}</span></p>`);
    }
    const busy = this.sessionAction === session.id;
    return html`<li class="oathid-session" data-session=${session.id} aria-labelledby=${`${id}-device`}>
      <p class="oathid-session-device" id=${`${id}-device`}>${this.deviceText(device.user_agent)}</p>
      ${session.current ? html`<p class="oathid-badge">${t('label.session.current')}</p>` : nothing}
      ${lines}
      <button
        type="button"
        class="oathid-button oathid-button-secondary"
        aria-describedby=${`${id}-device`}
        aria-disabled=${busy || this.busy ? 'true' : 'false'}
        @click=${() => void this.endSession(session)}
      >
        ${t(session.current ? 'button.session.sign_out' : 'button.session.revoke')}
      </button>
    </li>`;
  }

  private deviceText(userAgent: string | null | undefined): TemplateResult | string {
    const t = this.t;
    const { browser, os } = describeUserAgent(userAgent);
    if (browser && os) {
      return t('label.session.device', { browser, os });
    }
    if (browser || os) {
      return html`<span translate="no">${browser ?? os}</span>`;
    }
    return t('label.session.device_unknown');
  }

  /* The pseudo-locales of the tests format as English. */
  private intlLocale(): string {
    const lang = this.pageLang();
    return isTestLocale(lang) ? 'en' : lang;
  }

  private formatList(items: string[]): string {
    try {
      return new Intl.ListFormat(this.intlLocale(), { type: 'conjunction' }).format(items);
    } catch {
      return items.join(', ');
    }
  }

  private formatDate(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return iso;
    }
    try {
      return new Intl.DateTimeFormat(this.intlLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(date);
    } catch {
      return date.toISOString();
    }
  }

  private formatRelative(iso: string): string {
    const time = new Date(iso).getTime();
    if (Number.isNaN(time)) {
      return iso;
    }
    const seconds = Math.round((time - Date.now()) / 1000);
    const [unit, size] = RELATIVE_UNITS.find(([, s]) => Math.abs(seconds) >= s) ?? ['second', 1];
    try {
      return new Intl.RelativeTimeFormat(this.intlLocale(), { numeric: 'auto' }).format(Math.round(seconds / size), unit);
    } catch {
      return this.formatDate(iso);
    }
  }
}

/* A remove or revoke button of a list item is a secondary action, if the server gives no variant. */
function itemAction(node: FlowNode | UnknownNode): FlowNode | UnknownNode {
  if (node.type !== 'button' || !ITEM_ACTIONS.has(node.name ?? '') || node.attributes?.variant) {
    return node;
  }
  const button = node as ButtonNode;
  return { ...button, attributes: { ...button.attributes, variant: 'secondary' } };
}

