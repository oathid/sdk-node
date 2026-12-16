import type { Flow, RedirectNode } from './types';

/**
 * The upstream sign-in through a connection (social sign-in, OIDC or SAML 2.0).
 *
 * The steps `identifier` and `connection` have one `redirect` node for each connection. The
 * step `step_up` has one `redirect` node for each OIDC connection of the identity, for a
 * recent sign-in only. In browser mode, the UI opens the start URL in the same window.
 *
 * In native mode, the app opens the start URL in the system browser, for example with
 * `ASWebAuthenticationSession` or Custom Tabs. The flow then goes to the step
 * `connection_return`. After the provider, OathID sends the system browser to the
 * `return_to` of the flow, with the query parameters `flow` and `code`, or `flow` and
 * `error`. `FlowClient.completeConnection()` continues the flow with that return URI.
 */

/** The step of a native flow after the start URL of a `redirect` node. */
export const CONNECTION_RETURN_STEP = 'connection_return';

/* The hosts of an `http` start URL that the SDK accepts, for development only. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Return the `redirect` nodes of the current step: one node for each connection. */
export function redirectNodes(flow: Flow): RedirectNode[] {
  return (flow.step?.nodes ?? []).filter(
    (node): node is RedirectNode => node.type === 'redirect' && typeof (node as RedirectNode).url === 'string',
  );
}

/**
 * Return the start URL of a `redirect` node if a client can open it, else undefined. The URL
 * must be an `https` URL, or an `http` URL on `localhost`, `127.0.0.1` or `[::1]` for
 * development. With `issuer` (for example `client.baseUrl`), the URL must also have the
 * origin of the issuer, because the start URL has the issuer URL as its base. In native
 * mode, the URL has the query parameter `start`. Open the URL as it is, and do not change
 * its query.
 */
export function connectionStartUrl(node: RedirectNode, issuer?: string): string | undefined {
  if (typeof node?.url !== 'string' || !node.url) {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(node.url);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))) {
    return undefined;
  }
  if (issuer) {
    let origin: string;
    try {
      origin = new URL(issuer).origin;
    } catch {
      return undefined;
    }
    if (url.origin !== origin) {
      return undefined;
    }
  }
  return node.url;
}

/** The query parameters of the return URI after an upstream sign-in in native mode. */
export interface ConnectionReturn {
  /** The flow ID: the query parameter `flow`. */
  flowId: string;
  /** The one-time code: the query parameter `code`. OathID accepts it one time only, for a maximum of 5 minutes. */
  code?: string;
  /** The error after a failure at the provider: the query parameter `error`, for example `connection_failed`. */
  error?: string;
}

/* The position and the value of the last query parameter with a name, if it has a value. */
function lastParam(url: URL, name: string): { index: number; value: string } | undefined {
  let found: { index: number; value: string } | undefined;
  [...url.searchParams].forEach(([key, value], index) => {
    if (key === name) {
      found = value ? { index, value } : undefined;
    }
  });
  return found;
}

/**
 * Read the return URI of an upstream sign-in in native mode, for example
 * `com.example.app:/callback?flow=flw_1&code=abc`. Return undefined if the value is not a
 * return URI: it has no parameter `flow`, or it has no `code` and no `error`.
 *
 * OathID keeps the query of `return_to` and adds its parameters at the end. Thus the
 * function uses the last value of each parameter. If the URI has `code` and `error`, the
 * parameter that comes last applies.
 */
export function parseConnectionReturn(uri: string | URL): ConnectionReturn | undefined {
  let url: URL;
  try {
    url = typeof uri === 'string' ? new URL(uri) : uri;
  } catch {
    return undefined;
  }
  const flow = lastParam(url, 'flow');
  if (!flow) {
    return undefined;
  }
  const code = lastParam(url, 'code');
  const error = lastParam(url, 'error');
  if (error && (!code || error.index > code.index)) {
    return { flowId: flow.value, error: error.value };
  }
  return code ? { flowId: flow.value, code: code.value } : undefined;
}
