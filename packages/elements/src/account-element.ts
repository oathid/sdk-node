import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import {
  ProblemError,
  ReauthenticationRequiredError,
  hasErrors,
  type ButtonNode,
  type DeviceItem,
  type Flow,
  type FlowNode,
  type Message,
  type PasskeyNode,
  type SessionItem,
  type Step,
  type TextNode,
  type UnknownNode,
} from '@oathid/flow';
import { OathIDFlowElement } from './flow-element';
import { DEFAULT_TEXTS, isTestLocale } from './i18n';
import { isKnownNode, nodeGroup, stepBlocks, stepGroups, type StepBlock } from './render';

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
const DEVICES_SECTION = 'devices';
/* The group of the passkeys in the settings step. */
const PASSKEY_GROUP = 'passkey';
const SECURITY_KEY_GROUP = 'security_key';
/* The default and the maximum page size of GET /v1/sessions and GET /v1/devices. */
const DEFAULT_PAGE = 50;
const MAX_PAGE = 200;
const EXPORT_SECTION = 'export';

/* The query marker of the return from the step_up flow of an export. */
const EXPORT_MARKER = 'export';

/* The group of the linked accounts in the step `settings` (Preview 3). */
const CONNECTION_GROUP = 'connection';
/*
 * The step messages of the return from a provider after "Link {name}". OathID sends the
 * browser back to the account page, thus the page reads the flow again with these messages.
 */
const CONNECTION_RESULTS = new Set(['success.connection_linked', 'error.connection_linked_other', 'error.connection_failed']);

/* A time of the server in the RFC 3339 format, for example `2026-12-01T08:00:00Z`. */
const RFC3339_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i;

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
 * `<oathid-account>`: the account page. It uses the `settings` flow, the session endpoints
 * and the device endpoints.
 *
 * The step `settings` has nodes with a `group`. The generic renderer gives one form for
 * each group. This component puts each form into a section with an `h2`. It adds the
 * sessions section (`GET /v1/sessions`), the known devices (`GET /v1/devices`) and a link
 * to the data export (`GET /v1/session/export`). The other steps of the flow, for example
 * the TOTP enrollment, show as on the other screens.
 *
 * Each session that is not the current session has a "Revoke" button. The current
 * session has a "Sign out" button (`DELETE /v1/session`).
 *
 * Each known device has a "Revoke" button (`DELETE /v1/devices/{device_id}`). The page shows
 * a confirmation before it revokes the device of this browser. That revocation removes
 * the device cookie, but the session stays. If the server has no device endpoints (404),
 * the page shows no devices section.
 *
 * In a browser without WebAuthn, the section of the passkeys tells that this browser cannot
 * use passkeys, in place of the button "Add a passkey".
 *
 * The group `connection` is the section of the linked accounts. Each "Link {name}" link opens
 * the start URL of the connection in the same window. After the provider, OathID sends the
 * browser back to this page with the flow. The section of the linked accounts then shows the
 * result, and its heading gets the focus. The date of each credential uses `Intl`.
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
    devices: { state: true },
    devicesCursor: { state: true },
    devicesState: { state: true },
    devicesMessage: { state: true },
    deviceAction: { state: true },
    confirmDevice: { state: true },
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
  protected devices: DeviceItem[] = [];
  protected devicesCursor: string | null = null;
  /** `unavailable`: the server has no device endpoints. */
  protected devicesState: 'idle' | 'loading' | 'ready' | 'error' | 'unavailable' = 'idle';
  protected devicesMessage: SectionMessage | null = null;
  /** The ID of the device of a revoke in progress. */
  protected deviceAction: string | null = null;
  /** The ID of the current device while the page shows the confirmation of its revoke. */
  protected confirmDevice: string | null = null;
  /** A status text for the section of the last submit, if the server sent no message. */
  protected sectionNotice = '';
  /** The sign-in URL, when the server returned 401 or after the sign-out. */
  protected signInHref = '';
  protected signedOut = false;

  private sessionsSeq = 0;
  private devicesSeq = 0;
  /* The control of a device item that gets the focus after the next render. */
  private deviceFocus: { id: string; part: 'confirm' | 'revoke' } | undefined;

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
    if (this.devicesState === 'idle') {
      void this.loadDevices();
    }
    if (!this.exportChecked) {
      this.exportChecked = true;
      this.resumeExport();
    }
    if (this.focusAfterRender === 'step' && this.messageGroup === undefined && isConnectionReturn(step)) {
      /* The result of "Link {name}": the section of the linked accounts shows it, as after a submit in a group. */
      this.messageGroup = CONNECTION_GROUP;
      this.focusSection = `group:${CONNECTION_GROUP}`;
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

  /**
   * The step `settings` as the page shows it. The text of each credential gets the date in the
   * format of the locale (see `withCredentialDates`).
   *
   * In a browser without WebAuthn, the renderer shows no button "Add a passkey" and no button
   * "Add a security key". The section of the passkeys then tells that this browser cannot use
   * passkeys, and the section of the security keys tells that it cannot use security keys,
   * also if the person has none.
   */
  protected override displayStep(step: Step): Step {
    const shown = super.displayStep(step);
    if (!this.isSettingsStep(shown)) {
      return shown;
    }
    const dated = withCredentialDates(shown, (iso) => this.formatDay(iso));
    return this.passkeySupported ? dated : this.withoutPasskeyOffers(dated);
  }

  /* The step `settings` in a browser without WebAuthn. See displayStep. */
  private withoutPasskeyOffers(shown: Step): Step {
    const key = this.flowTextKey('info.passkey_unsupported');
    const notice = (k: string, fallback: string): Message => ({ key: k, text: DEFAULT_TEXTS[k] ?? DEFAULT_TEXTS[fallback]!, type: 'info' });
    /* In a settings step without groups, the passkey nodes have no group: one notice for all. */
    if (!stepGroups(shown).length) {
      return withPasskeyNotice(shown, '', notice(key, 'info.passkey_unsupported'));
    }
    const passkeys = withPasskeyNotice(shown, PASSKEY_GROUP, notice(key, 'info.passkey_unsupported'));
    return withPasskeyNotice(passkeys, SECURITY_KEY_GROUP, notice('info.security_key_unsupported', 'info.security_key_unsupported'));
  }

  protected override applyFocus(): void {
    const target = this.deviceFocus;
    if (target) {
      this.deviceFocus = undefined;
      const item = Array.from(this.querySelectorAll<HTMLElement>('[data-device]')).find((el) => el.dataset.device === target.id);
      const element = item?.querySelector<HTMLElement>(target.part === 'confirm' ? '.oathid-device-confirm-text' : 'button[data-action="revoke"]');
      if (element) {
        element.focus();
        return;
      }
    }
    super.applyFocus();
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
      /* The section shows the alert error.sessions.load for this state. */
      this.sessionsState = 'error';
    }
  }

  private async loadMoreSessions(): Promise<void> {
    if (!this.sessionsCursor || this.sessionsState === 'loading' || this.sessionAction) {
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
    const loaded = this.sessions.length;
    let message: SectionMessage;
    try {
      if (session.current) {
        await this.client.signOut();
        this.showSignedOut();
        return;
      }
      await this.client.revokeSession(session.id);
      message = { kind: 'status', text: this.t('status.session.revoked') };
      this.sessions = this.sessions.filter((s) => s.id !== session.id);
    } catch (error) {
      if (error instanceof ProblemError && error.status === 401) {
        this.requireSignIn();
        return;
      }
      const gone = error instanceof ProblemError && error.status === 404;
      message = gone ? { kind: 'status', text: this.t('status.session.not_found') } : { kind: 'alert', text: this.t('error.session.revoke') };
      if (gone) {
        this.sessions = this.sessions.filter((s) => s.id !== session.id);
      }
    } finally {
      this.sessionAction = null;
    }
    /*
     * Read again all the items that the page showed, thus "Show more" stays in effect. The
     * item is gone from the list before the read, thus a failed read does not show it again.
     */
    await this.loadSessions(undefined, loaded > DEFAULT_PAGE ? Math.min(loaded, MAX_PAGE) : undefined);
    if (this.status !== 'ready') {
      return;
    }
    this.sessionsMessage = message;
    this.focusSection = SESSIONS_SECTION;
  }

  /**
   * Read the first page of the known devices again, or the next page with `cursor`. With
   * `limit`, the first page has that number of items, for example all the loaded items.
   */
  async loadDevices(cursor?: string, limit?: number): Promise<void> {
    const seq = ++this.devicesSeq;
    this.devicesState = 'loading';
    try {
      const page = await this.client.listDevices({ ...(cursor ? { cursor } : {}), ...(limit ? { limit } : {}) });
      if (seq !== this.devicesSeq) {
        return;
      }
      this.devices = cursor ? [...this.devices, ...page.data.filter((d) => !this.devices.some((o) => o.id === d.id))] : page.data;
      this.devicesCursor = page.next_cursor;
      this.devicesState = 'ready';
    } catch (error) {
      if (seq !== this.devicesSeq) {
        return;
      }
      if (error instanceof ProblemError && error.status === 401) {
        this.requireSignIn();
        return;
      }
      if (error instanceof ProblemError && error.status === 404 && !cursor && !this.devices.length) {
        /* A server without the known devices (oathid/oathid#142): the page shows no devices section. */
        this.devicesState = 'unavailable';
        return;
      }
      /* The section shows the alert error.devices.load for this state. */
      this.devicesState = 'error';
    }
  }

  private async loadMoreDevices(): Promise<void> {
    if (!this.devicesCursor || this.devicesState === 'loading' || this.deviceAction) {
      return;
    }
    this.devicesMessage = null;
    await this.loadDevices(this.devicesCursor);
    if (!this.devicesCursor) {
      /* The "Show more" button is gone. Keep the focus in the section. */
      this.focusSection = DEVICES_SECTION;
      this.requestUpdate();
    }
  }

  private async retryDevices(): Promise<void> {
    this.devicesMessage = null;
    await this.loadDevices();
    this.focusSection = DEVICES_SECTION;
    this.requestUpdate();
  }

  /* The button "Revoke" of a device. For the device of this browser, show a confirmation first. */
  private askRevokeDevice(device: DeviceItem): void {
    if (this.deviceAction || this.busy) {
      return;
    }
    if (!device.current) {
      void this.revokeDevice(device);
      return;
    }
    this.devicesMessage = null;
    this.deviceFocus = { id: device.id, part: 'confirm' };
    this.confirmDevice = device.id;
  }

  private cancelRevokeDevice(device: DeviceItem): void {
    if (this.deviceAction) {
      return;
    }
    this.deviceFocus = { id: device.id, part: 'revoke' };
    this.confirmDevice = null;
  }

  /** Revoke a known device. The sessions stay. */
  private async revokeDevice(device: DeviceItem): Promise<void> {
    if (this.deviceAction || this.busy) {
      return;
    }
    this.deviceAction = device.id;
    this.devicesMessage = null;
    const loaded = this.devices.length;
    let message: SectionMessage;
    try {
      await this.client.revokeDevice(device.id);
      message = { kind: 'status', text: this.t(device.current ? 'status.device.revoked_current' : 'status.device.revoked') };
      this.devices = this.devices.filter((d) => d.id !== device.id);
    } catch (error) {
      if (error instanceof ProblemError && error.status === 401) {
        this.requireSignIn();
        return;
      }
      /* 404: the device is unknown, revoked or expired. Thus it is not active. */
      const gone = error instanceof ProblemError && error.status === 404;
      message = gone ? { kind: 'status', text: this.t('status.device.not_found') } : { kind: 'alert', text: this.t('error.device.revoke') };
      if (gone) {
        this.devices = this.devices.filter((d) => d.id !== device.id);
      }
    } finally {
      this.deviceAction = null;
      this.confirmDevice = null;
    }
    /*
     * Read again all the items that the page showed, thus "Show more" stays in effect. The
     * item is gone from the list before the read, thus a failed read does not show it again.
     */
    await this.loadDevices(undefined, loaded > DEFAULT_PAGE ? Math.min(loaded, MAX_PAGE) : undefined);
    if (this.status !== 'ready') {
      return;
    }
    this.devicesMessage = message;
    this.focusSection = DEVICES_SECTION;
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
      return html`${super.renderStep(step)}${this.renderSessions()}${this.renderDevices()}${this.renderExport()}`;
    }
    return super.renderStep(step);
  }

  protected override renderBlocks(step: Step, blocks: StepBlock[]): TemplateResult {
    if (!this.isSettingsStep(step)) {
      return super.renderBlocks(step, blocks);
    }
    /* The sessions, the devices and the data export come before the deletion, else at the end of the groups. */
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
      return html`${this.renderSessions()}${this.renderDevices()}${this.renderExport()}`;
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

  /* The status and the errors of a section, in a container that stays in the page. */
  private renderSectionMessages(...messages: Array<SectionMessage | null>): TemplateResult {
    return html`<div class="oathid-messages">
      ${messages.map((message) =>
        message
          ? html`<p class="oathid-message ${message.kind === 'alert' ? 'oathid-message-error' : 'oathid-message-success'}" role=${message.kind}>
              ${message.text}
            </p>`
          : nothing,
      )}
    </div>`;
  }

  /* The alert of a list that did not load. */
  private loadAlert(failed: boolean, key: string): SectionMessage | null {
    return failed ? { kind: 'alert', text: this.t(key) } : null;
  }

  private renderExport(): TemplateResult {
    const t = this.t;
    const headingId = `${this.idPrefix}-section-export`;
    const message = this.exportMessage;
    return html`<section class="oathid-section" data-section=${EXPORT_SECTION} aria-labelledby=${headingId}>
      <h2 class="oathid-section-title" id=${headingId} tabindex="-1">${t('title.account.export')}</h2>
      <p class="oathid-text">${t('info.account.export')}</p>
      ${this.renderSectionMessages(message)}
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
      ${this.renderSectionMessages(message, this.loadAlert(this.sessionsState === 'error', 'error.sessions.load'))}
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
            aria-disabled=${this.sessionsState === 'loading' || this.sessionAction ? 'true' : 'false'}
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

  private renderDevices(): TemplateResult | typeof nothing {
    if (this.devicesState === 'unavailable') {
      return nothing;
    }
    const t = this.t;
    const headingId = `${this.idPrefix}-section-devices`;
    return html`<section
      class="oathid-section"
      data-section=${DEVICES_SECTION}
      data-state=${this.devicesState}
      aria-labelledby=${headingId}
    >
      <h2 class="oathid-section-title" id=${headingId} tabindex="-1">${t('title.account.devices')}</h2>
      <p class="oathid-text">${t('info.account.devices')}</p>
      ${this.renderSectionMessages(this.devicesMessage, this.loadAlert(this.devicesState === 'error', 'error.devices.load'))}
      ${this.devicesState === 'loading' && !this.devices.length
        ? html`<p class="oathid-text" role="status">${t('status.devices.loading')}</p>`
        : nothing}
      ${this.devicesState === 'ready' && !this.devices.length ? html`<p class="oathid-text">${t('text.devices.empty')}</p>` : nothing}
      ${this.devices.length
        ? html`<ul class="oathid-devices" aria-labelledby=${headingId}>
            ${repeat(
              this.devices,
              (d) => d.id,
              (d) => this.renderDevice(d),
            )}
          </ul>`
        : nothing}
      ${this.devicesState === 'error'
        ? html`<button type="button" class="oathid-button oathid-button-secondary" @click=${() => void this.retryDevices()}>
            ${t('button.try_again')}
          </button>`
        : nothing}
      ${this.devicesCursor
        ? html`<button
            type="button"
            class="oathid-button oathid-button-secondary"
            aria-disabled=${this.devicesState === 'loading' || this.deviceAction ? 'true' : 'false'}
            @click=${() => void this.loadMoreDevices()}
          >
            ${t('button.devices.more')}
          </button>`
        : nothing}
    </section>`;
  }

  private renderDevice(device: DeviceItem): TemplateResult {
    const t = this.t;
    const id = `${this.idPrefix}-device-${device.id.replace(/[^A-Za-z0-9_-]/g, '_')}`;
    const disabled = this.deviceAction !== null || this.busy ? 'true' : 'false';
    const confirming = device.current && this.confirmDevice === device.id;
    return html`<li class="oathid-device" data-device=${device.id} aria-labelledby=${`${id}-name`}>
      <p class="oathid-device-name" id=${`${id}-name`}>${this.deviceText(device.user_agent)}</p>
      ${device.current ? html`<p class="oathid-badge">${t('label.device.current')}</p>` : nothing}
      ${typeof device.created_at === 'string' && device.created_at
        ? html`<p class="oathid-text">${t('label.device.added', { time: this.formatDate(device.created_at) })}</p>`
        : nothing}
      ${typeof device.last_used_at === 'string' && device.last_used_at
        ? html`<p class="oathid-text">${t('label.device.last_used', { time: this.formatRelative(device.last_used_at) })}</p>`
        : nothing}
      ${confirming
        ? html`<div
            class="oathid-device-confirm"
            role="group"
            aria-labelledby=${`${id}-confirm`}
            @keydown=${(e: KeyboardEvent) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                this.cancelRevokeDevice(device);
              }
            }}
          >
            <p class="oathid-text oathid-device-confirm-text" id=${`${id}-confirm`} tabindex="-1">${t('info.device.revoke_current')}</p>
            <button
              type="button"
              class="oathid-button oathid-button-primary"
              data-action="confirm"
              aria-disabled=${disabled}
              @click=${() => void this.revokeDevice(device)}
            >
              ${t('button.device.revoke_current')}
            </button>
            <button type="button" class="oathid-button oathid-button-secondary" data-action="cancel" @click=${() => this.cancelRevokeDevice(device)}>
              ${t('button.cancel')}
            </button>
          </div>`
        : html`<button
            type="button"
            class="oathid-button oathid-button-secondary"
            data-action="revoke"
            aria-describedby=${`${id}-name`}
            aria-disabled=${disabled}
            @click=${() => this.askRevokeDevice(device)}
          >
            ${t('button.device.revoke')}
          </button>`}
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

  /* The date without the time, for example "Dec 5, 2026" in English. */
  private formatDay(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return iso;
    }
    try {
      return new Intl.DateTimeFormat(this.intlLocale(), { dateStyle: 'medium' }).format(date);
    } catch {
      return iso;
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

/*
 * Put the notice in place of the passkey nodes of a group (an empty string for the nodes
 * without a group). Without WebAuthn, the renderer shows no passkey button, thus the section
 * tells that this browser cannot use passkeys. The messages of the passkey nodes stay as texts.
 */
function withPasskeyNotice(step: Step, group: string, notice: Message): Step {
  let placed = false;
  const inGroup = group ? { group } : {};
  const nodes = step.nodes.flatMap((node): Array<FlowNode | UnknownNode> => {
    if (node.type !== 'passkey' || nodeGroup(node) !== group) {
      return [node];
    }
    const messages = ((node as PasskeyNode).messages ?? []).map(
      (message, i): TextNode => ({ type: 'text', name: `passkey_message_${i}`, ...inGroup, text: message }),
    );
    if (placed) {
      return messages;
    }
    placed = true;
    return [{ type: 'text', name: `${group || 'passkey'}_unsupported`, ...inGroup, text: notice } satisfies TextNode, ...messages];
  });
  return placed ? { ...step, nodes } : step;
}

/*
 * Return true if the step has a message of the return from a provider after "Link {name}",
 * and the group `connection` that shows it.
 */
function isConnectionReturn(step: Step): boolean {
  return (
    (step.messages ?? []).some((m) => CONNECTION_RESULTS.has(m.key)) &&
    step.nodes.some((node) => isKnownNode(node) && nodeGroup(node) === CONNECTION_GROUP)
  );
}

/**
 * Put a date for the locale into the text of each credential (key `info.credential`) of a
 * step. The server gives `created_at` in the context as an RFC 3339 time, and the English
 * text of the label contains that time. The function puts `format(created_at)` into the
 * context, and the default text with its placeholders into the label. Thus the translator
 * puts the formatted date into the text of each language. A label with a `created_at`
 * value that is not an RFC 3339 time stays unchanged.
 */
export function withCredentialDates(step: Step, format: (iso: string) => string): Step {
  let changed = false;
  const nodes = step.nodes.map((node): FlowNode | UnknownNode => {
    const text = node.type === 'text' ? (node as TextNode).text : undefined;
    const created = text?.context?.created_at;
    if (!text || text.key !== 'info.credential' || typeof created !== 'string' || !RFC3339_TIME.test(created)) {
      return node;
    }
    changed = true;
    const label = { ...text, text: DEFAULT_TEXTS['info.credential']!, context: { ...text.context, created_at: format(created) } };
    return { ...(node as TextNode), text: label };
  });
  return changed ? { ...step, nodes } : step;
}

/* A remove or revoke button of a list item is a secondary action, if the server gives no variant. */
function itemAction(node: FlowNode | UnknownNode): FlowNode | UnknownNode {
  if (node.type !== 'button' || !ITEM_ACTIONS.has(node.name ?? '') || node.attributes?.variant) {
    return node;
  }
  const button = node as ButtonNode;
  return { ...button, attributes: { ...button.attributes, variant: 'secondary' } };
}

