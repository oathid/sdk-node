import { html, type TemplateResult } from 'lit';
import { OathIDFlowElement, recoveryLink } from './flow-element';
import { isTestLocale } from './i18n';

/**
 * `<oathid-logout>`: the confirmation of a sign-out (OpenID Connect RP-Initiated Logout 1.0,
 * section 2). If an end session request has no `id_token_hint`, the end session endpoint
 * starts a `logout` flow and sends the browser to this screen with the flow ID.
 *
 * In the step `logout`, the person confirms the sign-out. "Sign out" (`action` =
 * `logout`) ends the session. The result is `signed_out`, with the post-logout redirect URI
 * of the app or `null`. "Cancel" (`action` = `cancel`) keeps the session. The result is
 * `redirect` with `redirect_to` = `null`.
 *
 * Only the server starts a `logout` flow. Without a flow ID, the screen starts no flow, also
 * with `auto-start`. It shows an end state with a next action.
 *
 * Each state without a redirect gives at least one next action:
 * - "Back" to the previous page of the tab (normally the app), if the tab has a history.
 * - The link to the account page (attribute `account-href`, for example `/account`), if a
 *   client is known. The account page must have a client. The signed-out state does not
 *   show this link.
 * - Else the link to the start page (attribute `home-href`, default `/`).
 * The links get the client and the locale of the flow.
 */
export class OathIDLogoutElement extends OathIDFlowElement {
  static override properties = {
    ...OathIDFlowElement.properties,
    accountHref: { type: String, attribute: 'account-href' },
    homeHref: { type: String, attribute: 'home-href' },
  };

  /** The link to the account page, for example `/account`. */
  accountHref = '';
  /** The link to the start page. The screen shows it if no other next action is possible. */
  homeHref = '/';

  constructor() {
    super();
    this.flowType = 'logout';
  }

  /**
   * The link to the account page, with the client and the locale of the flow. Return
   * undefined if `account-href` is not set, if no client is known, or if the link is not
   * an http or https URL.
   */
  protected accountTarget(): string | undefined {
    const clientId = this.knownClientId();
    if (!this.accountHref || !clientId) {
      return undefined;
    }
    return this.linkWithFlow(this.accountHref);
  }

  /** The link to the start page, with the client and the locale of the flow. */
  protected homeTarget(): string | undefined {
    return this.linkWithFlow(this.homeHref || '/');
  }

  private linkWithFlow(href: string): string | undefined {
    /* The server is the authority for the locale. Only a test locale of the page stays. */
    const flowLocale = typeof this.flow?.locale === 'string' ? this.flow.locale : '';
    return recoveryLink(href, {
      client_id: this.knownClientId(),
      locale: isTestLocale(this.locale) ? this.locale : flowLocale || this.locale,
    });
  }

  private link(action: string, target: string | undefined, key: string, primary: boolean): TemplateResult | undefined {
    if (!target) {
      return undefined;
    }
    return html`<a
      class=${primary ? 'oathid-button oathid-button-primary' : 'oathid-button oathid-button-secondary'}
      data-action=${action}
      href=${target}
      >${this.t(key)}</a
    >`;
  }

  private hasHistory(): boolean {
    return (globalThis.history?.length ?? 0) > 1;
  }

  /*
   * The end states: the actions of the base component ("Back" or "Try again"), then the
   * account page. Without "Back" and without the account page, also the start page.
   */
  protected override renderEndActions(): TemplateResult[] {
    const actions = super.renderEndActions();
    const extra =
      this.link('account', this.accountTarget(), 'link.account', false) ??
      (this.hasHistory() ? undefined : this.link('home', this.homeTarget(), 'link.home', false));
    return extra ? [...actions, extra] : actions;
  }

  /*
   * A result without a URL: after "Cancel" (`redirect`), the session stays. After the
   * sign-out (`signed_out`) without a post-logout redirect URI, the session ended. The
   * screen offers "Back" to the app, the account page (only after "Cancel"), else the
   * start page.
   */
  protected override renderBody(): TemplateResult {
    const body = super.renderBody();
    const result = this.flow?.result ?? null;
    if (this.status !== 'complete' || !result || this.redirectTarget(result)) {
      return body;
    }
    const actions: TemplateResult[] = [];
    if (this.hasHistory()) {
      actions.push(
        html`<button type="button" class="oathid-button oathid-button-primary" data-action="back" @click=${() => globalThis.history.back()}>
          ${this.t('button.back')}
        </button>`,
      );
    }
    const account = result.type === 'redirect' ? this.link('account', this.accountTarget(), 'link.account', !actions.length) : undefined;
    if (account) {
      actions.push(account);
    }
    if (!actions.length) {
      const home = this.link('home', this.homeTarget(), 'link.home', true);
      if (home) {
        actions.push(home);
      }
    }
    return actions.length ? html`${body}<div class="oathid-actions">${actions}</div>` : body;
  }
}
