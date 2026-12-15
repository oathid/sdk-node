import '@oathid/elements';
import {
  DEFAULT_TEXTS,
  createTranslator,
  isTestLocale,
  localeDirection,
  registerTestLocales,
  type FlowChangeDetail,
} from '@oathid/elements';
import { resolveRoute } from './routes';
import '@oathid/theme/base.css';
import './app.css';

/*
 * The account app is a thin shell. It reads the route and the flow ID from the URL,
 * and puts the matching component into the page. The components use only the Flow API.
 */

/* The release version, for support. It is not visible on the screen. */
document.documentElement.dataset.oathidVersion = import.meta.env.VITE_OATHID_VERSION as string;

const params = new URLSearchParams(location.search);
const main = document.getElementById('main')!;

/*
 * The language and the direction of the page (record 0020). The server is the authority
 * for the locale of a flow. Before the flow loads, the page uses the query parameter
 * `locale`, else the language of the browser. A new flow gets `?locale=` in the `locale`
 * field of its start request. When the flow loads, the page uses `flow.locale`. Only a
 * test locale stays, because the server does not support it. Only test and development
 * builds register the test locales (VITE_OATHID_PSEUDO_LOCALES).
 */
if (import.meta.env.VITE_OATHID_PSEUDO_LOCALES === '1') {
  const { pseudoLocales } = await import('../../../test/ui/pseudo-locales');
  registerTestLocales(pseudoLocales);
}
const localeParam = params.get('locale');
function setLocale(locale: string): void {
  document.documentElement.lang = locale;
  document.documentElement.dir = localeDirection(locale);
}
setLocale(localeParam ?? (navigator.language || 'en'));

function setTitle(key: string): void {
  document.title = createTranslator({ lang: document.documentElement.lang })(key);
}

/*
 * The page title follows the heading of the component: the `consent` step has its own
 * title, else the title of the flow type. For example, the authorize endpoint can send a
 * `step_up` flow to `/sign-in?flow=`. A flow type without a title keeps the title of the route.
 */
function flowTitleKey(flow: FlowChangeDetail['flow'], routeTitleKey: string, stepTitle = true): string {
  if (stepTitle && flow.step?.name === 'consent') {
    return 'title.consent';
  }
  const key = `title.${flow.type}`;
  return key in DEFAULT_TEXTS ? key : routeTitleKey;
}

/*
 * Keep the flow ID and the client ID in the URL. Thus a page reload shows the same flow,
 * and "Start again" can start a new flow for the same client after the flow expired.
 */
function keepFlowInUrl(event: Event): void {
  const { flow } = (event as CustomEvent<FlowChangeDetail>).detail;
  if (!isTestLocale(localeParam) && typeof flow.locale === 'string' && flow.locale) {
    setLocale(flow.locale);
  }
  const url = new URL(location.href);
  url.searchParams.set('flow', flow.id);
  /* A new flow after a magic link that is not valid: the error of the link does not apply. */
  url.searchParams.delete('link_error');
  if (flow.client_id && !url.searchParams.has('client_id')) {
    url.searchParams.set('client_id', flow.client_id);
  }
  if (url.href !== location.href) {
    history.replaceState(history.state, '', url);
  }
}

/*
 * The link to the account recovery. The sign-in screen adds the client, the return URL and
 * the locale of its flow. The error screen has no flow, thus it gets them from the query.
 * The recovery needs a client, thus the error screen shows the link only with `client_id`.
 */
const RECOVERY_PATH = '/recovery';
function recoveryHrefFromQuery(): string | undefined {
  if (!params.get('client_id')) {
    return undefined;
  }
  const query = new URLSearchParams();
  for (const name of ['client_id', 'return_to', 'locale']) {
    const value = params.get(name);
    if (value) {
      query.set(name, value);
    }
  }
  const search = query.toString();
  return search ? `${RECOVERY_PATH}?${search}` : RECOVERY_PATH;
}

/*
 * The account page. The logout screen links to it after "Cancel" and in its end states,
 * but only if this app has the route of the account page.
 */
const ACCOUNT_PATH = '/account';
const hasAccountPage = resolveRoute(ACCOUNT_PATH).kind === 'flow';

const route = resolveRoute(location.pathname);

if (route.kind === 'redirect') {
  location.replace(route.to + location.search);
} else if (route.kind === 'error') {
  const known = location.pathname.replace(/\/+$/, '') === '/error';
  const element = document.createElement('oathid-error-screen');
  element.setAttribute('logo', '/oathid-lockup.svg');
  element.setAttribute('logo-dark', '/oathid-lockup-reverse.svg');
  element.setAttribute('logo-alt', 'OathID');
  element.setAttribute('code', params.get('code') ?? params.get('error') ?? (known ? '' : 'page_not_found'));
  const traceId = params.get('trace_id');
  if (traceId) {
    element.setAttribute('trace-id', traceId);
  }
  const description = params.get('error_description');
  if (description) {
    element.setAttribute('description', description);
  }
  const recoveryHref = recoveryHrefFromQuery();
  if (recoveryHref) {
    element.setAttribute('recovery-href', recoveryHref);
  }
  main.replaceChildren(element);
  setTitle('title.error');
} else {
  const element = document.createElement(route.tag);
  const flowId = params.get('flow');
  if (flowId) {
    element.setAttribute('flow', flowId);
  }
  const clientId = params.get('client_id');
  if (clientId) {
    element.setAttribute('client-id', clientId);
  }
  const returnTo = params.get('return_to');
  if (returnTo) {
    element.setAttribute('return-to', returnTo);
  }
  /* The logout screen ignores auto-start: only the end session endpoint starts a logout flow. */
  element.setAttribute('auto-start', '');
  /*
   * The sign-in screen links to the recovery. The `password` step also shows the link
   * "Forgot your password?" in a step_up flow and on the account page.
   */
  if (route.tag === 'oathid-sign-in' || route.tag === 'oathid-step-up' || route.tag === 'oathid-account') {
    element.setAttribute('recovery-href', RECOVERY_PATH);
  }
  /* After a magic link that is not valid, the link page sends the browser to `/sign-in?link_error=expired`. */
  if (route.tag === 'oathid-sign-in' && params.get('link_error') === 'expired') {
    element.setAttribute('link-error', 'expired');
  }
  if (route.tag === 'oathid-logout' && hasAccountPage) {
    element.setAttribute('account-href', ACCOUNT_PATH);
  }
  /* The OathID lockup. The logo of the theme of the tenant replaces it. */
  element.setAttribute('logo', '/oathid-lockup.svg');
  element.setAttribute('logo-dark', '/oathid-lockup-reverse.svg');
  element.setAttribute('logo-alt', 'OathID');
  if (localeParam) {
    element.setAttribute('locale', localeParam);
  }
  element.addEventListener('oathid-flow-start', keepFlowInUrl);
  element.addEventListener('oathid-flow-change', keepFlowInUrl);
  element.addEventListener('oathid-step', keepFlowInUrl);
  const titleKey = route.titleKey;
  for (const type of ['oathid-flow-start', 'oathid-flow-change', 'oathid-step']) {
    element.addEventListener(type, (event) => setTitle(flowTitleKey((event as CustomEvent<FlowChangeDetail>).detail.flow, titleKey)));
  }
  /* The link page of a registration has the title of the registration. */
  element.addEventListener('oathid-link-preview', (event) => {
    const key = `title.${(event as CustomEvent<{ flowType: string }>).detail.flowType}`;
    setTitle(key in DEFAULT_TEXTS ? key : titleKey);
  });
  element.addEventListener('oathid-complete', (event) =>
    setTitle(flowTitleKey((event as CustomEvent<FlowChangeDetail>).detail.flow, titleKey, false)),
  );
  main.replaceChildren(element);
  setTitle(route.titleKey);
}
