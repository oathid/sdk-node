import { useSyncExternalStore } from 'react';
import { FLOW_TYPES, type FlowType } from './api/types';

// The app uses hash routes. The server does not need a fallback route.

export type Route =
  | { name: 'sign-in' }
  | { name: 'tenants' }
  | { name: 'tenant-new' }
  | { name: 'tenant'; tenantId: string }
  | { name: 'clients'; tenantId: string }
  | { name: 'client-new'; tenantId: string }
  | { name: 'client'; tenantId: string; clientId: string }
  | { name: 'identities'; tenantId: string }
  | { name: 'identity-new'; tenantId: string }
  | { name: 'identity'; tenantId: string; identityId: string }
  | { name: 'audit-events'; tenantId: string }
  | { name: 'schemas'; tenantId: string }
  | { name: 'schema-new'; tenantId: string }
  | { name: 'schema'; tenantId: string; schemaId: string }
  | { name: 'signing-keys'; tenantId: string }
  | { name: 'api-keys' }
  | { name: 'api-key-new' }
  | { name: 'not-found' }
  // The configuration resources (oathid/sdk-node#14, part A).
  | { name: 'themes'; tenantId: string }
  | { name: 'theme-new'; tenantId: string }
  | { name: 'theme'; tenantId: string; themeId: string }
  | { name: 'risk-policy'; tenantId: string }
  | { name: 'flow-definitions'; tenantId: string }
  | { name: 'flow-definition'; tenantId: string; flowType: FlowType }
  | { name: 'webhooks'; tenantId: string }
  | { name: 'webhook-new'; tenantId: string }
  | { name: 'webhook'; tenantId: string; webhookId: string }
  // Connections and identity imports (oathid/sdk-node#15).
  | { name: 'connections'; tenantId: string }
  | { name: 'connection-new'; tenantId: string }
  | { name: 'connection'; tenantId: string; connectionId: string }
  | { name: 'identity-imports'; tenantId: string }
  | { name: 'identity-import-new'; tenantId: string }
  | { name: 'identity-import'; tenantId: string; importId: string }
  // Module configuration and tenant secrets (oathid/sdk-node#79).
  | { name: 'modules'; tenantId: string }
  | { name: 'secrets'; tenantId: string }
  // The hook migrate_credential of a tenant (oathid/sdk-node#107).
  | { name: 'migrate-hook'; tenantId: string };

export const DEFAULT_ROUTE: Route = { name: 'tenants' };

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/** Change a location hash, for example "#/tenants/ten_1", to a route. */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/\?.*$/, '');
  if (path === '' || path === '/') return DEFAULT_ROUTE;
  const parts = path.replace(/^\//, '').replace(/\/$/, '').split('/').map(decode);
  if (parts.some((p) => p === null || p === '')) return { name: 'not-found' };
  const [a, t, b, c, extra] = parts as string[];
  if (a === 'sign-in' && t === undefined) return { name: 'sign-in' };
  if (a === 'api-keys' && t === undefined) return { name: 'api-keys' };
  if (a === 'api-keys' && t === 'new' && b === undefined) return { name: 'api-key-new' };
  if (a !== 'tenants') return { name: 'not-found' };
  if (t === undefined) return { name: 'tenants' };
  if (t === 'new' && b === undefined) return { name: 'tenant-new' };
  if (b === undefined) return { name: 'tenant', tenantId: t };
  if (extra !== undefined) return { name: 'not-found' };
  if (b === 'clients') {
    if (c === undefined) return { name: 'clients', tenantId: t };
    if (c === 'new') return { name: 'client-new', tenantId: t };
    return { name: 'client', tenantId: t, clientId: c };
  }
  if (b === 'identities') {
    if (c === undefined) return { name: 'identities', tenantId: t };
    if (c === 'new') return { name: 'identity-new', tenantId: t };
    return { name: 'identity', tenantId: t, identityId: c };
  }
  if (b === 'audit-events' && c === undefined) return { name: 'audit-events', tenantId: t };
  if (b === 'schemas') {
    if (c === undefined) return { name: 'schemas', tenantId: t };
    if (c === 'new') return { name: 'schema-new', tenantId: t };
    return { name: 'schema', tenantId: t, schemaId: c };
  }
  if (b === 'keys' && c === undefined) return { name: 'signing-keys', tenantId: t };
  // The configuration resources (oathid/sdk-node#14, part A).
  if (b === 'themes') {
    if (c === undefined) return { name: 'themes', tenantId: t };
    if (c === 'new') return { name: 'theme-new', tenantId: t };
    return { name: 'theme', tenantId: t, themeId: c };
  }
  if (b === 'risk-policy' && c === undefined) return { name: 'risk-policy', tenantId: t };
  if (b === 'flow-definitions') {
    if (c === undefined) return { name: 'flow-definitions', tenantId: t };
    const flowType = FLOW_TYPES.find((type) => type === c);
    if (flowType) return { name: 'flow-definition', tenantId: t, flowType };
  }
  if (b === 'webhooks') {
    if (c === undefined) return { name: 'webhooks', tenantId: t };
    if (c === 'new') return { name: 'webhook-new', tenantId: t };
    return { name: 'webhook', tenantId: t, webhookId: c };
  }
  // Connections and identity imports (oathid/sdk-node#15).
  if (b === 'connections') {
    if (c === undefined) return { name: 'connections', tenantId: t };
    if (c === 'new') return { name: 'connection-new', tenantId: t };
    return { name: 'connection', tenantId: t, connectionId: c };
  }
  if (b === 'identity-imports') {
    if (c === undefined) return { name: 'identity-imports', tenantId: t };
    if (c === 'new') return { name: 'identity-import-new', tenantId: t };
    return { name: 'identity-import', tenantId: t, importId: c };
  }
  // Module configuration and tenant secrets (oathid/sdk-node#79).
  if (b === 'modules' && c === undefined) return { name: 'modules', tenantId: t };
  if (b === 'secrets' && c === undefined) return { name: 'secrets', tenantId: t };
  // The hook migrate_credential of a tenant (oathid/sdk-node#107).
  if (b === 'hooks' && c === 'migrate-credential') return { name: 'migrate-hook', tenantId: t };
  return { name: 'not-found' };
}

/** Make the href of a route. */
export function routeHref(route: Route): string {
  const e = encodeURIComponent;
  switch (route.name) {
    case 'sign-in':
      return '#/sign-in';
    case 'tenants':
      return '#/tenants';
    case 'tenant-new':
      return '#/tenants/new';
    case 'tenant':
      return `#/tenants/${e(route.tenantId)}`;
    case 'clients':
      return `#/tenants/${e(route.tenantId)}/clients`;
    case 'client-new':
      return `#/tenants/${e(route.tenantId)}/clients/new`;
    case 'client':
      return `#/tenants/${e(route.tenantId)}/clients/${e(route.clientId)}`;
    case 'identities':
      return `#/tenants/${e(route.tenantId)}/identities`;
    case 'identity-new':
      return `#/tenants/${e(route.tenantId)}/identities/new`;
    case 'identity':
      return `#/tenants/${e(route.tenantId)}/identities/${e(route.identityId)}`;
    case 'audit-events':
      return `#/tenants/${e(route.tenantId)}/audit-events`;
    case 'schemas':
      return `#/tenants/${e(route.tenantId)}/schemas`;
    case 'schema-new':
      return `#/tenants/${e(route.tenantId)}/schemas/new`;
    case 'schema':
      return `#/tenants/${e(route.tenantId)}/schemas/${e(route.schemaId)}`;
    case 'signing-keys':
      return `#/tenants/${e(route.tenantId)}/keys`;
    case 'api-keys':
      return '#/api-keys';
    case 'api-key-new':
      return '#/api-keys/new';
    case 'not-found':
      return '#/not-found';
    // The configuration resources (oathid/sdk-node#14, part A).
    case 'themes':
      return `#/tenants/${e(route.tenantId)}/themes`;
    case 'theme-new':
      return `#/tenants/${e(route.tenantId)}/themes/new`;
    case 'theme':
      return `#/tenants/${e(route.tenantId)}/themes/${e(route.themeId)}`;
    case 'risk-policy':
      return `#/tenants/${e(route.tenantId)}/risk-policy`;
    case 'flow-definitions':
      return `#/tenants/${e(route.tenantId)}/flow-definitions`;
    case 'flow-definition':
      return `#/tenants/${e(route.tenantId)}/flow-definitions/${e(route.flowType)}`;
    case 'webhooks':
      return `#/tenants/${e(route.tenantId)}/webhooks`;
    case 'webhook-new':
      return `#/tenants/${e(route.tenantId)}/webhooks/new`;
    case 'webhook':
      return `#/tenants/${e(route.tenantId)}/webhooks/${e(route.webhookId)}`;
    // Connections and identity imports (oathid/sdk-node#15).
    case 'connections':
      return `#/tenants/${e(route.tenantId)}/connections`;
    case 'connection-new':
      return `#/tenants/${e(route.tenantId)}/connections/new`;
    case 'connection':
      return `#/tenants/${e(route.tenantId)}/connections/${e(route.connectionId)}`;
    case 'identity-imports':
      return `#/tenants/${e(route.tenantId)}/identity-imports`;
    case 'identity-import-new':
      return `#/tenants/${e(route.tenantId)}/identity-imports/new`;
    case 'identity-import':
      return `#/tenants/${e(route.tenantId)}/identity-imports/${e(route.importId)}`;
    // Module configuration and tenant secrets (oathid/sdk-node#79).
    case 'modules':
      return `#/tenants/${e(route.tenantId)}/modules`;
    case 'secrets':
      return `#/tenants/${e(route.tenantId)}/secrets`;
    // The hook migrate_credential of a tenant (oathid/sdk-node#107).
    case 'migrate-hook':
      return `#/tenants/${e(route.tenantId)}/hooks/migrate-credential`;
  }
}

/** Go to a route. Replace the history entry if replace is true. */
export function navigate(route: Route, replace = false): void {
  const href = routeHref(route);
  if (replace) {
    history.replaceState(history.state, '', href);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = href;
  }
}

/** Change the URL without a hashchange event. */
export function replaceUrl(route: Route): void {
  const href = routeHref(route);
  if (window.location.hash !== href) history.replaceState(history.state, '', href);
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** Read the current hash. Render again when it changes. */
export function useHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}

export function tenantIdOf(route: Route): string | null {
  return 'tenantId' in route ? route.tenantId : null;
}
