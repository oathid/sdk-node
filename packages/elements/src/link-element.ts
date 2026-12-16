import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import {
  FlowClient,
  FlowExpiredError,
  NetworkError,
  ProblemError,
  RateLimitedError,
  type LinkPreview,
  type LinkResult,
  type Problem,
  type Theme,
} from '@oathid/flow';
import { applyTheme, colorMode } from '@oathid/theme';
import { createTranslator, formatNumber, pluralKey, type Translate } from './i18n';
import { installStyles } from './styles';
import { safeRedirect } from './flow-element';

type LinkStatus = 'loading' | 'ready' | 'busy' | 'failed' | 'expired' | 'done';

/** The detail of the `oathid-link-complete` event. */
export interface LinkCompleteDetail {
  flowId: string;
  flowType: string;
  /** The page of the flow, for example `/sign-in?flow=flw_1`. */
  url: string;
}

/** The detail of the `oathid-link-preview` event. */
export interface LinkPreviewDetail {
  /** The type of the flow of the token, for example `sign_in` or `registration`. */
  flowType: string;
}

/** The detail of the `oathid-link-expired` event. */
export interface LinkExpiredDetail {
  /** The sign-in page with `link_error=expired`, and the client and the return URL if they are known. */
  url: string;
}

/** Return the token of a magic link from the fragment of a URL (`#token=...`), or an empty string. */
export function linkToken(hash: string | null | undefined): string {
  return new URLSearchParams((hash ?? '').replace(/^#/, '')).get('token') ?? '';
}

/**
 * Return the page of the flow of a used link: the registration page for a `registration`
 * flow, else the sign-in page. The URL has the flow ID, and the locale if the page has one.
 */
export function linkFlowUrl(
  result: LinkResult,
  pages: { signIn: string; registration: string },
  options: { base?: string; locale?: string } = {},
): string {
  const page = result.flow_type === 'registration' ? pages.registration : pages.signIn;
  const url = new URL(page, options.base ?? globalThis.location?.href);
  url.searchParams.set('flow', result.flow_id);
  if (options.locale) {
    url.searchParams.set('locale', options.locale);
  }
  return url.href;
}

/**
 * Return the sign-in page after a link that is not valid: `link_error=expired`, with the
 * `client_id` and the `return_to` of the problem if the server knows the flow of the token.
 */
export function expiredLinkUrl(signIn: string, problem: Problem | undefined, options: { base?: string; locale?: string } = {}): string {
  const url = new URL(signIn, options.base ?? globalThis.location?.href);
  url.searchParams.set('link_error', 'expired');
  if (typeof problem?.client_id === 'string' && problem.client_id) {
    url.searchParams.set('client_id', problem.client_id);
  }
  if (typeof problem?.return_to === 'string' && problem.return_to) {
    url.searchParams.set('return_to', problem.return_to);
  }
  if (options.locale) {
    url.searchParams.set('locale', options.locale);
  }
  return url.href;
}

/**
 * `<oathid-link>`: the page of a magic link (`{ui_url}/link#token=...`).
 *
 * The page reads the token from the fragment of its URL, and removes the fragment from the
 * address bar. The component keeps the token in memory only: never in a query, a storage or
 * a log. A preview (`POST /v1/links` with the token alone) gives the masked address of the
 * flow. The page shows "Sign in as {address} on this device?" with that address, never with
 * a value of the URL, and one button. The button uses the token, and the page goes to the
 * sign-in page or the registration page of the flow. Mail scanners open the link, but they
 * do not select the button. Thus they do not use the token.
 *
 * The preview also gives the `client_id` and the `return_to` of the flow. The page keeps them,
 * and writes them into the query of the address bar. After a reload, the host page gives
 * them back in `client-id` and `return-to`.
 *
 * A token that is not valid sends the browser to the sign-in page with `link_error=expired`.
 * A page without a token does the same, for example after a reload. The sign-in page gets the
 * client and the return URL of the problem, else the client and the return URL of the page.
 * With a client, "Sign in" on that page starts a new flow.
 *
 * Attributes: `base-url`, `sign-in-url` (default `/sign-in`), `registration-url` (default
 * `/registration`), `client-id`, `return-to`, `locale`, `no-redirect`, `no-theme`, `logo`,
 * `logo-dark` and `logo-alt`.
 *
 * Events: `oathid-link-preview` (the flow type of the token is known), and
 * `oathid-link-complete` and `oathid-link-expired`. Cancel one of the last two events to
 * stop the navigation.
 */
export class OathIDLinkElement extends LitElement {
  static override properties = {
    baseUrl: { type: String, attribute: 'base-url' },
    signInUrl: { type: String, attribute: 'sign-in-url' },
    registrationUrl: { type: String, attribute: 'registration-url' },
    clientId: { type: String, attribute: 'client-id' },
    returnTo: { type: String, attribute: 'return-to' },
    locale: { type: String },
    noRedirect: { type: Boolean, attribute: 'no-redirect' },
    noTheme: { type: Boolean, attribute: 'no-theme' },
    logo: { type: String },
    logoDark: { type: String, attribute: 'logo-dark' },
    logoAlt: { type: String, attribute: 'logo-alt' },
    theme: { attribute: false },
    status: { state: true },
    preview: { state: true },
    failure: { state: true },
    target: { state: true },
  };

  baseUrl = '';
  signInUrl = '/sign-in';
  registrationUrl = '/registration';
  /**
   * The client of the link, for example from the query after a reload. The preview of the
   * token replaces it with the client of the flow of the token.
   */
  clientId = '';
  /** The return URL of the link, with `client-id`. The preview of the token replaces it. */
  returnTo = '';
  /** The locale of the page, for example from the URL. The next page gets it. */
  locale = '';
  noRedirect = false;
  noTheme = false;
  logo = '';
  logoDark = '';
  logoAlt = '';
  theme: Theme | null = null;
  protected status: LinkStatus = 'loading';
  protected preview: LinkPreview | null = null;
  /** The text and the trace ID of an error that is not permanent. "Try again" sends the request again. */
  protected failure: { text: string; traceId?: string | undefined } | null = null;
  /** The next page, when the page used the token or when the token is not valid. */
  protected target = '';

  /* The token of the link. Only this field has it, and only until the token is used. */
  #token = '';
  #tokenRead = false;
  #clientInstance: FlowClient | undefined;
  #focusTitle = false;
  #darkQuery: MediaQueryList | undefined;

  /** The Flow API client. Set it to use a client with different options. */
  get client(): FlowClient {
    this.#clientInstance ??= new FlowClient({ baseUrl: this.baseUrl, mode: 'browser' });
    return this.#clientInstance;
  }

  set client(value: FlowClient) {
    this.#clientInstance = value;
  }

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    installStyles(this.ownerDocument);
    this.classList.add('oathid-root');
    this.readToken();
    this.#darkQuery = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    this.#darkQuery?.addEventListener('change', this.onSchemeChange);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#darkQuery?.removeEventListener('change', this.onSchemeChange);
  }

  private readonly onSchemeChange = (): void => {
    if (this.theme) {
      applyTheme(this.theme, this, { mode: colorMode(this) });
    }
  };

  /*
   * Read the token from the fragment one time. Remove the fragment from the address bar and
   * from the history entry. Thus the token is not in the URL after the read.
   */
  private readToken(): void {
    if (this.#tokenRead) {
      return;
    }
    this.#tokenRead = true;
    const location = globalThis.location;
    if (!location?.hash) {
      return;
    }
    this.#token = linkToken(location.hash);
    const url = new URL(location.href);
    url.hash = '';
    globalThis.history?.replaceState(globalThis.history.state, '', `${url.pathname}${url.search}`);
  }

  override firstUpdated(): void {
    void this.loadTheme();
    void this.loadPreview();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('theme') && this.theme) {
      applyTheme(this.theme, this, { mode: colorMode(this) });
    }
    if (changed.has('baseUrl') && changed.get('baseUrl') !== undefined) {
      this.#clientInstance = undefined;
    }
  }

  protected override updated(): void {
    if (this.#focusTitle) {
      this.#focusTitle = false;
      this.querySelector<HTMLElement>('.oathid-title')?.focus();
    }
  }

  /** The translate function of the page language, with the texts of the theme. */
  protected get t(): Translate {
    return createTranslator({ lang: this.pageLang(), overrides: this.theme?.texts });
  }

  private pageLang(): string {
    return this.closest('[lang]')?.getAttribute('lang') || this.ownerDocument?.documentElement.lang || 'en';
  }

  private async loadTheme(): Promise<void> {
    if (this.noTheme || this.theme) {
      return;
    }
    try {
      /* The page does not know the flow of the link at this time: the default theme of the tenant applies. */
      this.theme = await this.client.theme();
    } catch {
      /* The theme is optional. The default tokens apply. */
    }
  }

  private show(status: LinkStatus): void {
    this.status = status;
    this.#focusTitle = true;
  }

  /** Read the preview of the token. The token stays valid. */
  private async loadPreview(): Promise<void> {
    if (!this.#token) {
      this.expired(undefined);
      return;
    }
    this.status = 'loading';
    this.failure = null;
    try {
      this.preview = await this.client.previewLink(this.#token);
      this.keepClient(this.preview);
      this.show('ready');
      this.dispatchEvent(
        new CustomEvent<LinkPreviewDetail>('oathid-link-preview', { detail: { flowType: this.preview.flow_type }, bubbles: true, composed: true }),
      );
    } catch (error) {
      this.fail(error, 'loading');
    }
  }

  /*
   * Keep the client and the return URL of the flow of the token. Write them into the query of
   * the address bar, never the token. Thus after a reload, the page knows the client. A flow
   * without a client (`null`) removes the client of the page. A server before oathid/oathid
   * 0.24.0 does not give the member: then the page keeps its attributes.
   */
  private keepClient(preview: LinkPreview): void {
    if (preview.client_id === undefined) {
      return;
    }
    this.clientId = typeof preview.client_id === 'string' ? preview.client_id : '';
    this.returnTo = this.clientId && typeof preview.return_to === 'string' ? preview.return_to : '';
    const location = globalThis.location;
    if (!location) {
      return;
    }
    const url = new URL(location.href);
    url.hash = '';
    for (const [name, value] of [
      ['client_id', this.clientId],
      ['return_to', this.returnTo],
    ] as const) {
      if (value) {
        url.searchParams.set(name, value);
      } else {
        url.searchParams.delete(name);
      }
    }
    if (url.href !== location.href) {
      globalThis.history?.replaceState(globalThis.history.state, '', `${url.pathname}${url.search}`);
    }
  }

  /** Use the token, then go to the page of the flow. */
  private async useToken(): Promise<void> {
    if (this.status !== 'ready' || !this.#token) {
      return;
    }
    this.status = 'busy';
    this.failure = null;
    try {
      const result = await this.client.useLink(this.#token);
      this.#token = '';
      const url = linkFlowUrl(
        result,
        { signIn: this.signInUrl || '/sign-in', registration: this.registrationUrl || '/registration' },
        this.locale ? { locale: this.locale } : {},
      );
      this.target = url;
      this.show('done');
      this.navigate('oathid-link-complete', { flowId: result.flow_id, flowType: result.flow_type, url } satisfies LinkCompleteDetail, url);
    } catch (error) {
      this.fail(error, 'ready');
    }
  }

  /*
   * Go to the sign-in page with `link_error=expired`. The client and the return URL of the
   * problem apply. Without a client in the problem, the client and the return URL of the page
   * apply. A return URL without a client does not apply.
   */
  private expired(problem: Problem | undefined): void {
    this.#token = '';
    const problemClient = typeof problem?.client_id === 'string' && problem.client_id !== '';
    const known = problemClient ? problem : this.clientId ? { client_id: this.clientId, return_to: this.returnTo || null } : undefined;
    const url = expiredLinkUrl(this.signInUrl || '/sign-in', known, this.locale ? { locale: this.locale } : {});
    this.target = url;
    this.show('expired');
    this.navigate('oathid-link-expired', { url } satisfies LinkExpiredDetail, url);
  }

  private fail(error: unknown, retry: 'loading' | 'ready'): void {
    /* A token that is not valid, or a different request error (for example a token that is not complete), does not change with a new attempt. */
    if (error instanceof FlowExpiredError || (error instanceof ProblemError && error.status >= 400 && error.status < 500 && !(error instanceof RateLimitedError))) {
      this.expired(error.problem);
      return;
    }
    const lang = this.pageLang();
    let text: string;
    if (error instanceof RateLimitedError) {
      text =
        error.retryAfter !== undefined
          ? this.t(pluralKey('error.rate_limited.seconds', error.retryAfter, lang), { seconds: formatNumber(error.retryAfter, lang) })
          : this.t('error.rate_limited');
    } else if (error instanceof NetworkError) {
      text = this.t('error.network');
    } else {
      text = this.t('error.unknown');
    }
    this.failure = { text, traceId: error instanceof ProblemError ? error.traceId : undefined };
    /* After a failed preview, "Try again" reads the preview again. After a failed use, the button stays. */
    this.show(retry === 'loading' || !this.preview ? 'failed' : 'ready');
  }

  private navigate<T>(type: string, detail: T, url: string): void {
    const proceed = this.dispatchEvent(new CustomEvent<T>(type, { detail, bubbles: true, composed: true, cancelable: true }));
    if (proceed && !this.noRedirect) {
      globalThis.location?.replace(url);
    }
  }

  private renderLogo(): TemplateResult | typeof nothing {
    const themed = safeRedirect(this.theme?.logo_url ?? undefined);
    if (themed) {
      const alt = typeof this.theme?.logo_alt === 'string' ? this.theme.logo_alt : (this.theme?.name ?? '');
      return html`<img class="oathid-logo" src=${themed} alt=${alt} />`;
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

  private renderFailure(): TemplateResult | typeof nothing {
    const failure = this.failure;
    if (!failure) {
      return nothing;
    }
    return html`<p class="oathid-message oathid-message-error" role="alert">${failure.text}</p>
      ${failure.traceId ? html`<p class="oathid-trace">${this.t('label.trace_id')}: <span translate="no">${failure.traceId}</span></p>` : nothing}`;
  }

  private renderBody(): TemplateResult {
    const t = this.t;
    switch (this.status) {
      case 'loading':
        return html`<p class="oathid-text" role="status">${t('status.loading')}</p>`;
      case 'done':
        /* The page goes to the flow. If the page does not go, for example after a cancelled event, the link stays. */
        return html`<p class="oathid-message oathid-message-success" role="status">${t('status.redirect')}</p>
          <div class="oathid-actions">
            <a class="oathid-button oathid-button-primary" href=${this.target}>${t('button.continue')}</a>
          </div>`;
      case 'expired':
        return html`<p class="oathid-message oathid-message-error" role="alert">${t('error.link_expired')}</p>
          <div class="oathid-actions">
            <a class="oathid-button oathid-button-primary" href=${this.target}>${t('button.sign_in')}</a>
          </div>`;
      case 'failed':
        return html`<div class="oathid-messages">${this.renderFailure()}</div>
          <div class="oathid-actions">
            <button type="button" class="oathid-button oathid-button-primary" data-action="try_again" @click=${() => void this.loadPreview()}>
              ${t('button.try_again')}
            </button>
          </div>`;
      default: {
        const busy = this.status === 'busy';
        return html`<div class="oathid-messages">${this.renderFailure()}</div>
          <p class="oathid-text">${t('info.link_confirm', { address: this.preview?.address ?? '' })}</p>
          <div class="oathid-actions">
            <button
              type="button"
              class="oathid-button oathid-button-primary"
              data-action="link_continue"
              aria-disabled=${busy ? 'true' : 'false'}
              @click=${() => void this.useToken()}
            >
              ${t('button.link_continue')}
            </button>
          </div>
          <p class="oathid-visually-hidden" role="status">${busy ? t('status.busy') : ''}</p>`;
      }
    }
  }

  protected override render(): TemplateResult {
    const title = this.preview?.flow_type === 'registration' ? 'title.registration' : 'title.sign_in';
    return html`<div class="oathid-card">
      ${this.renderLogo()}
      <h1 class="oathid-title" tabindex="-1">${this.t(title)}</h1>
      ${this.renderBody()}
    </div>`;
  }
}
