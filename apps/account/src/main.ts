import '@oathid/elements';
import { createTranslator, type FlowChangeDetail } from '@oathid/elements';
import { resolveRoute } from './routes.js';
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
const t = createTranslator({ lang: document.documentElement.lang });

function setTitle(key: string): void {
  document.title = t(key);
}

/*
 * Keep the flow ID and the client ID in the URL. Thus a page reload shows the same flow,
 * and "Start again" can start a new flow for the same client after the flow expired.
 */
function keepFlowInUrl(event: Event): void {
  const { flow } = (event as CustomEvent<FlowChangeDetail>).detail;
  const url = new URL(location.href);
  url.searchParams.set('flow', flow.id);
  if (flow.client_id && !url.searchParams.has('client_id')) {
    url.searchParams.set('client_id', flow.client_id);
  }
  if (url.href !== location.href) {
    history.replaceState(history.state, '', url);
  }
}

const route = resolveRoute(location.pathname);

if (route.kind === 'redirect') {
  location.replace(route.to + location.search);
} else if (route.kind === 'error') {
  const known = location.pathname.replace(/\/+$/, '') === '/error';
  const element = document.createElement('oathid-error-screen');
  element.setAttribute('code', params.get('code') ?? params.get('error') ?? (known ? '' : 'page_not_found'));
  const traceId = params.get('trace_id');
  if (traceId) {
    element.setAttribute('trace-id', traceId);
  }
  const description = params.get('error_description');
  if (description) {
    element.setAttribute('description', description);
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
  element.setAttribute('auto-start', '');
  element.addEventListener('oathid-flow-start', keepFlowInUrl);
  element.addEventListener('oathid-flow-change', keepFlowInUrl);
  element.addEventListener('oathid-step', keepFlowInUrl);
  main.replaceChildren(element);
  setTitle(route.titleKey);
}
