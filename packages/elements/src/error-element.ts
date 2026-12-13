import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { DEFAULT_TEXTS, createTranslator } from './i18n.js';
import { installStyles } from './styles.js';
import { safeRedirect } from './flow-element.js';

/**
 * `<oathid-error-screen>`: the error screen.
 *
 * Attributes: `code` (an error code), `trace-id`, `description` (a text from the
 * server, used when the code is not known) and `retry-href` (the link of "Start again",
 * default `/sign-in`).
 * Each error screen gives a next action: start again, or go back.
 */
export class OathIDErrorElement extends LitElement {
  static override properties = {
    code: { type: String },
    traceId: { type: String, attribute: 'trace-id' },
    description: { type: String },
    retryHref: { type: String, attribute: 'retry-href' },
    logo: { type: String },
    logoDark: { type: String, attribute: 'logo-dark' },
    logoAlt: { type: String, attribute: 'logo-alt' },
  };

  code = '';
  traceId = '';
  description = '';
  retryHref = '/sign-in';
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
    const logo = this.logo ? safeRedirect(this.logo) : undefined;
    const dark = this.logoDark ? safeRedirect(this.logoDark) : undefined;
    return html`<div class="oathid-card">
      ${logo
        ? html`<picture>
            ${dark ? html`<source srcset=${dark} media="(prefers-color-scheme: dark)" />` : nothing}
            <img class="oathid-logo" src=${logo} alt=${this.logoAlt} width="1000" height="256" />
          </picture>`
        : nothing}
      <h1 class="oathid-title" tabindex="-1">${t('title.error')}</h1>
      <p class="oathid-message oathid-message-error" role="alert">${this.message()}</p>
      <p class="oathid-text">${t('error.page.description')}</p>
      ${this.code ? html`<p class="oathid-trace">${t('label.code')}: <span translate="no">${this.code}</span></p>` : nothing}
      ${this.traceId ? html`<p class="oathid-trace">${t('label.trace_id')}: <span translate="no">${this.traceId}</span></p>` : nothing}
      <div class="oathid-actions">
        <a class="oathid-button oathid-button-primary" href=${retry}>${t('button.start_again')}</a>
        ${canGoBack
          ? html`<button type="button" class="oathid-button oathid-button-secondary" @click=${() => this.back()}>
              ${t('button.back')}
            </button>`
          : nothing}
      </div>
    </div>`;
  }
}
