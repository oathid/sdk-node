import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { DEFAULT_TEXTS, createTranslator } from './i18n';
import { installStyles } from './styles';
import { safeRedirect } from './flow-element';

/* The error codes that offer the account recovery, in addition to the codes that are not known. */
const RECOVERY_CODES = new Set(['access_denied']);

/* The codes that are not about the account. The recovery does not help for them. */
const NO_RECOVERY_CODES = new Set([
  'page_not_found',
  'invalid_request',
  'invalid_scope',
  'invalid_client',
  'unauthorized_client',
  'unsupported_response_type',
  'server_error',
  'temporarily_unavailable',
]);

/**
 * Return true if the error screen of a code offers the account recovery: for
 * `access_denied`, and for a code that the UI does not know (also an empty code). The
 * codes that are not about the account (for example `server_error`) do not offer it.
 */
export function errorOffersRecovery(code: string | null | undefined): boolean {
  if (!code) {
    return true;
  }
  if (NO_RECOVERY_CODES.has(code)) {
    return false;
  }
  return RECOVERY_CODES.has(code) || !(`error.${code}` in DEFAULT_TEXTS);
}

/**
 * `<oathid-error-screen>`: the error screen.
 *
 * Attributes: `code` (an error code), `trace-id`, `description` (a text from the
 * server, used when the code is not known), `retry-href` (the link of "Start again",
 * default `/sign-in`) and `recovery-href` (the link to the account recovery).
 * Each error screen gives a next action: start again, or go back. For `access_denied`
 * and for a code that is not known, the screen also offers the account recovery, if
 * `recovery-href` is set.
 */
export class OathIDErrorElement extends LitElement {
  static override properties = {
    code: { type: String },
    traceId: { type: String, attribute: 'trace-id' },
    description: { type: String },
    retryHref: { type: String, attribute: 'retry-href' },
    recoveryHref: { type: String, attribute: 'recovery-href' },
    logo: { type: String },
    logoDark: { type: String, attribute: 'logo-dark' },
    logoAlt: { type: String, attribute: 'logo-alt' },
  };

  code = '';
  traceId = '';
  description = '';
  retryHref = '/sign-in';
  /** The link to the account recovery. Without it, the screen shows no link to the recovery. */
  recoveryHref = '';
  /** The logo, its version for the dark mode, and its alt text. */
  logo = '';
  logoDark = '';
  logoAlt = '';

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    installStyles(this.ownerDocument);
    this.classList.add('oathid-root');
  }

  private message(): string {
    const lang = this.closest('[lang]')?.getAttribute('lang') || 'en';
    const t = createTranslator({ lang });
    const key = `error.${this.code}`;
    if (this.code && key in DEFAULT_TEXTS) {
      return t(key);
    }
    return this.description || t('error.unknown');
  }

  private back(): void {
    globalThis.history?.back();
  }

  protected override render(): TemplateResult {
    const lang = this.closest('[lang]')?.getAttribute('lang') || 'en';
    const t = createTranslator({ lang });
    const retry = safeRedirect(this.retryHref) ?? '/sign-in';
    const canGoBack = (globalThis.history?.length ?? 0) > 1;
    const recovery = this.recoveryHref && errorOffersRecovery(this.code) ? safeRedirect(this.recoveryHref) : undefined;
    const logo = this.logo ? safeRedirect(this.logo) : undefined;
    const dark = this.logoDark ? safeRedirect(this.logoDark) : undefined;
    return html`<div class="oathid-card">
      ${logo
        ? html`<picture>
            ${dark ? html`<source srcset=${dark} media="(prefers-color-scheme: dark)" />` : nothing}
            <img class="oathid-logo" src=${logo} alt=${this.logoAlt} width="198" height="64" />
          </picture>`
        : nothing}
      <h1 class="oathid-title" tabindex="-1">${t('title.error')}</h1>
      <p class="oathid-message oathid-message-error" role="alert">${this.message()}</p>
      <p class="oathid-text">${t('error.page.description')}</p>
      ${this.code ? html`<p class="oathid-trace">${t('label.code')}: <span translate="no">${this.code}</span></p>` : nothing}
      ${this.traceId ? html`<p class="oathid-trace">${t('label.trace_id')}: <span translate="no">${this.traceId}</span></p>` : nothing}
      <div class="oathid-actions">
        <a class="oathid-button oathid-button-primary" href=${retry}>${t('button.start_again')}</a>
        ${recovery
          ? html`<a class="oathid-button oathid-button-secondary" data-action="recovery" href=${recovery}>
              ${t('link.recovery')}
            </a>`
          : nothing}
        ${canGoBack
          ? html`<button type="button" class="oathid-button oathid-button-secondary" @click=${() => this.back()}>
              ${t('button.back')}
            </button>`
          : nothing}
      </div>
    </div>`;
  }
}
