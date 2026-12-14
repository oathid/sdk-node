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
 * The attribute `account-href` sets the link to the account page, for example `/account`.
 * The end states and the state after "Cancel" show this link as a next action. The link
 * gets the client and the locale of the flow. The account page must have a client, thus
 * the link shows only if a client is known.
 */
export class OathIDLogoutElement extends OathIDFlowElement {
  static override properties = {
    ...OathIDFlowElement.properties,
    accountHref: { type: String, attribute: 'account-href' },
  };

  /** The link to the account page, for example `/account`. */
  accountHref = '';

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
    /* The server is the authority for the locale. Only a test locale of the page stays. */
    const flowLocale = typeof this.flow?.locale === 'string' ? this.flow.locale : '';
    return recoveryLink(this.accountHref, {
      client_id: clientId,
      locale: isTestLocale(this.locale) ? this.locale : flowLocale || this.locale,
    });
  }

  private accountLink(primary: boolean): TemplateResult | undefined {
    const target = this.accountTarget();
    if (!target) {
      return undefined;
    }
    return html`<a
      class=${primary ? 'oathid-button oathid-button-primary' : 'oathid-button oathid-button-secondary'}
      data-action="account"
      href=${target}
      >${this.t('link.account')}</a
    >`;
  }

  /* The end states also offer the account page. */
  protected override renderEndActions(): TemplateResult[] {
    const actions = super.renderEndActions();
    const account = this.accountLink(false);
    return account ? [...actions, account] : actions;
  }

  /*
   * After "Cancel", the session stays and the result has no URL. The screen then offers
   * "Back" (to the app) and the account page.
   */
  protected override renderBody(): TemplateResult {
    const body = super.renderBody();
    const result = this.flow?.result ?? null;
    if (this.status !== 'complete' || result?.type !== 'redirect' || this.redirectTarget(result)) {
      return body;
    }
    const actions: TemplateResult[] = [];
    if ((globalThis.history?.length ?? 0) > 1) {
      actions.push(
        html`<button type="button" class="oathid-button oathid-button-primary" data-action="back" @click=${() => globalThis.history.back()}>
          ${this.t('button.back')}
        </button>`,
      );
    }
    const account = this.accountLink(!actions.length);
    if (account) {
      actions.push(account);
    }
    return actions.length ? html`${body}<div class="oathid-actions">${actions}</div>` : body;
  }
}
