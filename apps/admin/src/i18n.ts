// Translation keys and the UI locale of the admin app (record 0020).
// Release 0.1 has one real translation: English. Test and development builds can register
// test locales (the pseudo-locales of record 0020). A production build has none.

export type MessageValues = Record<string, string | number>;

/** The English texts. Keep them exactly as they are: the tests depend on them. */
const en: Record<string, string> = {
  // App frame
  'app.name': 'OathID Admin',
  'app.area': 'Admin',
  'app.pageTitle': '{title} - OathID Admin',
  'app.skipLink': 'Skip to main content',
  'app.version': 'Version {version}',
  'app.signOut': 'Sign out',
  'app.sessionEnded': 'The API key is not valid now. Sign in again.',
  'app.signedOut': 'You are signed out.',

  // The API key of the session and its role (oathid/sdk-node#16)
  'principal.key': 'API key',
  'principal.roleLabel': 'Role',
  'principal.role.owner': 'Owner',
  'principal.role.tenantAdmin': 'Tenant admin',
  'principal.role.supportAgent': 'Support agent',
  'principal.role.auditor': 'Auditor',
  'principal.title': 'Signing in',
  'principal.loading': 'Loading the role of the API key.',
  'principal.error': 'Cannot load the role of the API key.',
  'principal.retry': 'Try again',
  'notPermitted.title': 'No access to this page',
  'notPermitted.text': 'The role of the API key does not give access to this page.',
  'notPermitted.link': 'Go to the start page',
  'tenantPicker.assigned': 'The API key gives access to these tenants.',
  'tenantPicker.listLabel': 'Tenants of the API key',
  'tenantPicker.lead': 'The API key gives access to all tenants. Type the ID of a tenant to open it.',
  'tenantPicker.formLabel': 'Open a tenant',
  'tenantPicker.idLabel': 'Tenant ID',
  'tenantPicker.idHint': 'For example, ten_01JF6P.',
  'tenantPicker.idMissing': 'Type a tenant ID.',
  'tenantPicker.noPage': 'The role of the API key does not give access to a page of this tenant.',
  'tenantPicker.submit': 'Open tenant',

  // Main navigation
  'nav.label': 'Main',
  'nav.tenants': 'Tenants',
  'nav.tenant': 'Tenant',
  'nav.overview': 'Overview',
  'nav.clients': 'Clients',
  'nav.identities': 'Identities',
  'nav.auditEvents': 'Audit events',

  // Shared texts
  'common.yes': 'Yes',
  'common.no': 'No',
  'common.cancel': 'Cancel',
  'common.status': 'Status',
  'common.code': 'Code',
  'common.traceId': 'Trace ID',
  'common.otherFields': 'Other fields',
  'common.loadingMore': 'Loading more',
  'field.required': ' (required)',
  'field.errorPrefix': 'Error: ',
  'field.error.required': 'Type a value.',
  'field.error.taken': 'This value is already in use.',
  'field.error.tooLong': 'The value is too long.',
  'field.error.tooShort': 'The value is too short.',
  'field.error.detail': '{detail} ({code})',
  'field.error.invalid': 'The value is not valid ({code}).',
  'form.notCreated': 'The item is not created.',
  'form.correctFields': 'Correct the fields that show an error. Then try again.',
  'form.unmatched': '{pointer}: {text}',
  'form.contrast.title': 'These color pairs do not have the contrast of WCAG 2.2 level AA:',
  'form.contrast.item': '{scheme}: {foreground} on {background} has a contrast of {ratio}:1. The minimum is {required}:1.',
  'form.contrast.itemNoMinimum': '{scheme}: {foreground} on {background} has a contrast of {ratio}:1.',
  'form.contrast.light': 'Light colors',
  'form.contrast.dark': 'Dark colors',
  'form.contrast.anyScheme': 'Colors',

  // Column headers and property names
  'col.name': 'Name',
  'col.slug': 'Slug',
  'col.issuer': 'Issuer',
  'col.id': 'ID',
  'col.created': 'Created',
  'col.updated': 'Updated',
  'col.domain': 'Domain',
  'col.uiUrl': 'UI URL',
  'col.type': 'Type',
  'col.authentication': 'Authentication',
  'col.clientAuthentication': 'Client authentication',
  'col.firstParty': 'First party',
  'col.identifier': 'Identifier',
  'col.state': 'State',
  'col.lock': 'Lock',
  'col.value': 'Value',
  'col.verified': 'Verified',
  'col.verifiedAt': 'Verified at',
  'col.transports': 'Transports',
  'col.backedUp': 'Backed up',
  'col.lastUsed': 'Last used',
  'col.status': 'Status',
  'col.amr': 'Methods (AMR)',
  'col.acr': 'ACR',
  'col.authenticated': 'Authenticated',
  'col.expires': 'Expires',
  'col.ipAddress': 'IP address',
  'col.userAgent': 'User agent',
  'col.time': 'Time',
  'col.action': 'Action',
  'col.actor': 'Actor',
  'col.target': 'Target',
  'col.causeCodes': 'Cause codes',
  'col.schema': 'Schema',
  'col.clientId': 'Client ID',
  'col.redirectUris': 'Redirect URIs',
  'col.postLogoutRedirectUris': 'Post-logout redirect URIs',
  'col.allowedOrigins': 'Allowed origins',
  'col.grantTypes': 'Grant types',
  'col.scopes': 'Scopes',
  'col.idTokenAlg': 'ID token algorithm',
  'col.theme': 'Theme',

  // Lists
  'list.tenants.loading': 'Loading tenants.',
  'list.tenants.error': 'Cannot load the tenants.',
  'list.tenants.empty': 'No tenants found.',
  'list.tenants.count': 'Showing {count} tenants.',
  'list.tenants.loadMore': 'Load more tenants',
  'list.tenants.loadingMore': 'Loading more tenants.',
  'list.tenants.moreError': 'Cannot load more tenants.',
  'list.clients.loading': 'Loading clients.',
  'list.clients.error': 'Cannot load the clients.',
  'list.clients.empty': 'No clients found.',
  'list.clients.count': 'Showing {count} clients.',
  'list.clients.loadMore': 'Load more clients',
  'list.clients.loadingMore': 'Loading more clients.',
  'list.clients.moreError': 'Cannot load more clients.',
  'list.identities.loading': 'Loading identities.',
  'list.identities.error': 'Cannot load the identities.',
  'list.identities.empty': 'No identities found.',
  'list.identities.count': 'Showing {count} identities.',
  'list.identities.loadMore': 'Load more identities',
  'list.identities.loadingMore': 'Loading more identities.',
  'list.identities.moreError': 'Cannot load more identities.',
  'list.auditEvents.loading': 'Loading audit events.',
  'list.auditEvents.error': 'Cannot load the audit events.',
  'list.auditEvents.empty': 'No audit events found.',
  'list.auditEvents.count': 'Showing {count} audit events.',
  'list.auditEvents.loadMore': 'Load more audit events',
  'list.auditEvents.loadingMore': 'Loading more audit events.',
  'list.auditEvents.moreError': 'Cannot load more audit events.',

  // Sign-in page
  'signIn.title': 'Sign in',
  'signIn.intro': 'Type an Admin API key to sign in.',
  'signIn.keyLabel': 'API key',
  'signIn.keyHint': 'The key starts with {prefix}. This browser tab keeps the key until you sign out or close the tab.',
  'signIn.keyMissing': 'Type the API key.',
  'signIn.keyPrefix': 'The key must start with {prefix}.',
  'signIn.keyWrong': 'The key is not correct.',
  'signIn.keyForbidden': 'The key does not give access to the Admin API.',
  'signIn.failed': 'The sign-in failed.',
  'signIn.submit': 'Sign in',
  'signIn.busy': 'Signing in',

  // Tenants
  'tenants.title': 'Tenants',
  'tenants.create': 'Create tenant',
  'tenants.lead': 'A tenant has its own users, clients and settings.',
  'tenants.caption': 'Tenants',
  'tenant.title': 'Tenant',
  'tenant.pageTitle': 'Tenant {name}',
  'tenant.loading': 'Loading the tenant.',
  'tenant.error': 'Cannot load the tenant.',
  'tenant.lead': 'Tenant details.',
  'tenant.settings': 'Settings',
  'tenant.manage': 'Manage this tenant',
  'tenantNew.title': 'Create a tenant',
  'tenantNew.created': 'The tenant is created.',
  'tenantNew.open': 'Open the tenant',
  'tenantNew.another': 'Create another tenant',
  'tenantNew.formHeading': 'Tenant details',
  'tenantNew.slugHint': 'Use 2 to 63 lowercase letters, digits and hyphens.',
  'tenantNew.domainHint': 'The host and an optional port. If you type a domain and no issuer, the issuer is https://{domain}.',
  'tenantNew.issuerLabel': 'Issuer URL',
  'tenantNew.issuerHint': 'Type an issuer if you do not type a domain. Without a domain, the issuer must end with /t/{slug}.',
  'tenantNew.uiUrlHint': 'The URL of the user-facing UI. If you do not type it, the API uses the issuer URL.',
  'tenantNew.submit': 'Create tenant',
  'tenantNew.busy': 'Creating tenant',
  'tenantNew.error.slugMissing': 'Type a slug.',
  'tenantNew.error.slugInvalid': 'Use 2 to 63 lowercase letters, digits and hyphens. Start with a letter or a digit.',
  'tenantNew.error.nameMissing': 'Type a name.',
  'tenantNew.error.domainInvalid': 'Type a host and an optional port, for example id.example.com.',
  'tenantNew.error.urlInvalid': 'Type a full URL, for example https://id.example.com.',
  'tenantNew.error.issuerMissing': 'Type an issuer URL, or type a domain.',

  // Clients
  'clients.title': 'Clients',
  'clients.create': 'Create client',
  'clients.lead': 'Clients are the applications that use this tenant to sign in users.',
  'clients.caption': 'Clients',
  'client.title': 'Client',
  'client.pageTitle': 'Client {name}',
  'client.loading': 'Loading the client.',
  'client.error': 'Cannot load the client.',
  'client.lead': 'Client details.',
  'client.jwks': 'Public keys (JWKS)',
  'authMethod.none': 'None (public client with PKCE)',
  'authMethod.clientSecretBasic': 'Client secret (HTTP Basic)',
  'authMethod.privateKeyJwt': 'Private key JWT',
  'clientNew.title': 'Create a client',
  'clientNew.created': 'The client is created.',
  'clientNew.open': 'Open the client',
  'clientNew.another': 'Create another client',
  'clientNew.formHeading': 'Client details',
  'clientNew.methodSecret': 'Client secret: confidential client',
  'clientNew.methodNone': 'None: public client with PKCE',
  'clientNew.methodHint': 'With a client secret, the API shows the secret one time after you create the client.',
  'clientNew.redirectHint': 'Type one URI on each line.',
  'clientNew.originsHint':
    'Type one origin on each line, for example https://app.example.com. The origins control CORS and the return_to of browser flows.',
  'clientNew.firstPartyLabel': 'First-party client',
  'clientNew.firstPartyHint': 'Only a first-party client can start native flows.',
  'clientNew.submit': 'Create client',
  'clientNew.busy': 'Creating client',
  'clientNew.error.nameMissing': 'Type a name.',
  'clientNew.error.uriInvalid': 'This URI is not valid: {uri}',
  'clientNew.error.originInvalid': 'This origin is not valid: {origin}. Type a scheme, a host and an optional port only.',
  'clientNew.secretCopyNow': 'Copy the client secret now.',
  'clientNew.secretOnce': ' You cannot see it again.',
  'clientNew.secretCopy': 'Copy secret',
  'clientNew.secretCopied': 'The secret is copied.',
  'clientNew.secretNotCopied': 'The browser did not copy the secret. Select the text and copy it.',

  // Identities
  'identities.title': 'Identities',
  'identities.create': 'Create identity',
  'identities.lead': 'An identity is a user of this tenant.',
  'identities.searchLabel': 'Find identities',
  'identities.identifierHint': 'Type an email address or another identifier.',
  'identities.search': 'Search',
  'identities.clear': 'Clear search',
  'identities.resultsFor': 'Results for ',
  'identities.resultsEnd': '.',
  'identities.caption': 'Identities',
  'identity.title': 'Identity',
  'identity.pageTitle': 'Identity {name}',
  'identity.loading': 'Loading the identity.',
  'identity.error': 'Cannot load the identity.',
  'identity.lead': 'Identity details.',
  'identity.notLocked': 'Not locked',
  'identity.lockedUntil': 'Locked until {time}',
  'identity.lockedUntilCause': 'Locked until {time}. Cause: {cause}.',
  'identity.identifiers': 'Identifiers',
  'identity.noIdentifiers': 'No identifiers found.',
  'identity.traits': 'Traits',
  'identity.credentials': 'Credentials',
  'identity.credentials.loading': 'Loading the credentials.',
  'identity.credentials.error': 'Cannot load the credentials.',
  'identity.credentials.empty': 'No credentials found.',
  'identity.sessions': 'Sessions',
  'identity.sessions.loading': 'Loading the sessions.',
  'identity.sessions.error': 'Cannot load the sessions.',
  'identity.sessions.empty': 'No sessions found.',
  'session.revoked': 'Revoked',
  'session.revokedCause': 'Revoked ({cause})',
  'session.expired': 'Expired',
  'session.active': 'Active',
  'identityNew.title': 'Create an identity',
  'identityNew.created': 'The identity is created.',
  'identityNew.open': 'Open the identity',
  'identityNew.another': 'Create another identity',
  'identityNew.formHeading': 'Identity details',
  'identityNew.emailLabel': 'Email address',
  'identityNew.submit': 'Create identity',
  'identityNew.busy': 'Creating identity',
  'identityNew.error.emailMissing': 'Type an email address.',
  'identityNew.error.emailInvalid': 'Type a valid email address, for example name@example.com.',
  'identityNew.error.emailTaken': 'Another identity has this email address.',

  // Audit events
  'audit.title': 'Audit events',
  'audit.lead': 'Audit events record the changes and sign-in activity in this tenant.',
  'audit.filterLabel': 'Filter audit events',
  'audit.actorHint': 'The ID of the actor, for example an identity ID or an API key ID.',
  'audit.targetHint': 'The ID of the target resource.',
  'audit.actionHint': 'For example, identity.created.',
  'audit.since': 'Since (UTC)',
  'audit.until': 'Until (UTC)',
  'audit.apply': 'Apply filters',
  'audit.clear': 'Clear filters',
  'audit.caption': 'Audit events',

  // Not found
  'notFound.title': 'Page not found',
  'notFound.text': 'This page does not exist.',
  'notFound.link': 'Go to the list of tenants',

  // API errors without a problem document
  'api.noAnswer': 'The server did not answer.',
  'api.unauthenticated': 'The API key is not valid.',
  'api.forbidden': 'The API key does not give access to this item.',
  'api.notFound': 'The item does not exist.',
  'api.serverError': 'The server has a problem.',
  'api.failedStatus': 'The request failed with status {status}.',
  'api.unexpected': 'An unexpected error occurred.',
  'api.network': 'Make sure that the network connection operates. Then try again.',

  // Schemas, signing keys and API keys
  'nav.schemas': 'Schemas',
  'nav.signingKeys': 'Signing keys',
  'nav.apiKeys': 'API keys',
  'col.traits': 'Traits',
  'col.trait': 'Trait',
  'col.format': 'Format',
  'col.required': 'Required',
  'col.keyId': 'Key ID',
  'col.algorithm': 'Algorithm',
  'col.activated': 'Activated',
  'col.role': 'Role',
  'col.tenants': 'Tenants',
  'col.actions': 'Actions',
  'list.schemas.loading': 'Loading schemas.',
  'list.schemas.error': 'Cannot load the schemas.',
  'list.schemas.empty': 'No schemas found.',
  'list.schemas.count': 'Showing {count} schemas.',
  'list.schemas.loadMore': 'Load more schemas',
  'list.schemas.loadingMore': 'Loading more schemas.',
  'list.schemas.moreError': 'Cannot load more schemas.',
  'list.apiKeys.loading': 'Loading API keys.',
  'list.apiKeys.error': 'Cannot load the API keys.',
  'list.apiKeys.empty': 'No API keys found.',
  'list.apiKeys.count': 'Showing {count} API keys.',
  'list.apiKeys.loadMore': 'Load more API keys',
  'list.apiKeys.loadingMore': 'Loading more API keys.',
  'list.apiKeys.moreError': 'Cannot load more API keys.',
  'schemas.title': 'Identity schemas',
  'schemas.create': 'Create schema',
  'schemas.lead': 'A schema sets the traits of the identities of this tenant. A schema does not change after its creation.',
  'schemas.caption': 'Identity schemas',
  'schema.title': 'Identity schema',
  'schema.pageTitle': 'Schema {name}',
  'schema.loading': 'Loading the schema.',
  'schema.error': 'Cannot load the schema.',
  'schema.lead': 'A schema does not change after its creation. To change the traits, create a new schema.',
  'schema.traits': 'Traits',
  'schema.traitsCaption': 'The traits of this schema',
  'schema.noTraits': 'The schema has no traits.',
  'schema.json': 'JSON Schema',
  'schema.jsonHint': 'Each list item is one member of a JSON object or one item of a JSON array.',
  'schema.jsonText': 'JSON text',
  'schema.createNew': 'Create a new schema',
  'schemaNew.title': 'Create a schema',
  'schemaNew.lead': 'You cannot change a schema after you create it. To change the traits later, create a new schema.',
  'schemaNew.formHeading': 'Schema details',
  'schemaNew.idLabel': 'Schema ID',
  'schemaNew.idHint': 'Optional. Use sch_ and then letters, digits and underscores. If you do not type an ID, OathID makes one.',
  'schemaNew.schemaLabel': 'JSON Schema',
  'schemaNew.schemaHint':
    'A JSON Schema (draft 2020-12) for the traits. A string property with "x-oathid": {"identifier": "email"} is an identifier.',
  'schemaNew.submit': 'Create schema',
  'schemaNew.busy': 'Creating schema',
  'schemaNew.created': 'The schema is created.',
  'schemaNew.open': 'Open the schema',
  'schemaNew.another': 'Create another schema',
  'schemaNew.error.nameMissing': 'Type a name.',
  'schemaNew.error.idInvalid': 'Use sch_ and then letters, digits and underscores only.',
  'schemaNew.error.idTaken': 'This tenant has a schema with this ID. Type a different ID.',
  'schemaNew.error.schemaMissing': 'Type the JSON Schema.',
  'schemaNew.error.schemaSyntax': 'The text is not valid JSON. Correct the syntax.',
  'schemaNew.error.schemaNotObject': 'The schema must be a JSON object.',
  'keys.title': 'Signing keys',
  'keys.lead':
    'OathID signs the tokens of this tenant with the current key of each algorithm. The JWKS also publishes the next key and the previous key. Thus clients can verify tokens before and after a rotation.',
  'keys.loading': 'Loading the signing keys.',
  'keys.error': 'Cannot load the signing keys.',
  'keys.empty': 'No signing keys found.',
  'keys.caption': 'Signing keys',
  'keys.rotateHeading': 'Key rotation',
  'keys.rotateIntro': 'A rotation changes the state of the keys of each algorithm. You cannot undo a rotation.',
  'keys.rotate': 'Rotate keys',
  'keys.confirmTitle': 'Rotate the signing keys of this tenant?',
  'keys.effect.next': 'The next key becomes the current key. OathID signs new tokens with it.',
  'keys.effect.current': 'The current key becomes the previous key. Clients can verify the tokens that it signed until the next rotation.',
  'keys.effect.previous':
    'The previous key is retired. The JWKS does not publish it, thus clients cannot verify the tokens that it signed.',
  'keys.effect.new': 'OathID makes a new next key.',
  'keys.confirm': 'Rotate the keys',
  'keys.busy': 'Rotating the keys',
  'keys.rotateError': 'The keys are not rotated.',
  'keys.rotated': 'The signing keys are rotated.',
  'keyState.current': 'Current',
  'keyState.next': 'Next',
  'keyState.previous': 'Previous',
  'keyState.retired': 'Retired',
  'role.owner': 'Owner',
  'role.tenantAdmin': 'Tenant admin',
  'role.supportAgent': 'Support agent',
  'role.auditor': 'Auditor',
  'role.owner.hint': 'Owner: all operations, also on API keys and tenants.',
  'role.tenantAdmin.hint': 'Tenant admin: all operations on the resources of the tenants of the key.',
  'role.supportAgent.hint': 'Support agent: read identities, sessions and audit events. Unlock identities and revoke sessions.',
  'role.auditor.hint': 'Auditor: read only.',
  'apiKeys.title': 'API keys',
  'apiKeys.create': 'Create API key',
  'apiKeys.lead': 'API keys give access to the Admin API. OathID keeps only a hash of each key.',
  'apiKeys.caption': 'API keys',
  'apiKeys.allTenants': 'All tenants',
  'apiKeys.active': 'Active',
  'apiKeys.revokedAt': 'Revoked on {time}',
  'apiKeys.revoke': 'Revoke',
  'apiKeys.revokeLabel': 'Revoke {name}',
  'apiKeys.confirmTitle': 'Revoke this API key?',
  'apiKeys.effect': 'Apps and people that use this key cannot use the Admin API after the revocation. You cannot undo a revocation.',
  'apiKeys.confirm': 'Revoke the key',
  'apiKeys.busy': 'Revoking the key',
  'apiKeys.revokeError': 'The API key is not revoked.',
  'apiKeys.revoked': 'The API key {name} is revoked.',
  'apiKeyNew.title': 'Create an API key',
  'apiKeyNew.formHeading': 'API key details',
  'apiKeyNew.nameHint': 'A name that tells who uses the key, for example "Support desk".',
  'apiKeyNew.accessLabel': 'Tenant access',
  'apiKeyNew.accessHint': 'With all tenants, the key also gets access to the tenants that you create later.',
  'apiKeyNew.accessAll': 'All tenants',
  'apiKeyNew.accessSelected': 'Selected tenants only',
  'apiKeyNew.tenantsLegend': 'Tenants',
  'apiKeyNew.submit': 'Create API key',
  'apiKeyNew.busy': 'Creating API key',
  'apiKeyNew.created': 'The API key is created.',
  'apiKeyNew.keyCopyNow': 'Copy the API key now.',
  'apiKeyNew.keyOnce': 'The app does not show it again, and OathID keeps only a hash of it.',
  'apiKeyNew.keyCopy': 'Copy key',
  'apiKeyNew.keyCopied': 'The key is copied.',
  'apiKeyNew.keyNotCopied': 'The browser did not copy the key. Select the text and copy it.',
  'apiKeyNew.back': 'Go to the API keys',
  'apiKeyNew.another': 'Create another API key',
  'apiKeyNew.error.nameMissing': 'Type a name.',
  'apiKeyNew.error.tenantsMissing': 'Select one or more tenants, or select all tenants.',
};

/** The translation files. Release 0.1 has English only. */
const catalogs: Record<string, Record<string, string>> = { en };

const RTL_LANGUAGES = ['ar', 'he', 'fa', 'ur'];

function readLocale(): string {
  let requested: string | null = null;
  try {
    requested = new URLSearchParams(window.location.search).get('locale');
  } catch {
    requested = null;
  }
  const raw = requested || (typeof navigator !== 'undefined' ? navigator.language : '') || 'en';
  try {
    return Intl.getCanonicalLocales(raw)[0] ?? 'en';
  } catch {
    return 'en';
  }
}

/** The UI locale: ?locale= in the URL query, else the language of the browser, else en. */
export const locale: string = readLocale();
const language = locale.split('-')[0]!.toLowerCase();
const catalog: Record<string, string> = catalogs[locale] ?? catalogs[language] ?? en;

/** Test locales. A test or a development build registers them before the first render. */
export interface TestLocales {
  has(locale: string): boolean;
  direction(locale: string): 'ltr' | 'rtl' | undefined;
  /** Transform a text template. The `{name}` placeholders must stay unchanged. */
  transform(text: string, locale: string): string;
}

let testLocales: TestLocales | undefined;

/** Register test locales. Only test and development builds call this function. */
export function registerTestLocales(locales: TestLocales | undefined): void {
  testLocales = locales;
}

/** The text direction of the UI locale. */
export function direction(): 'ltr' | 'rtl' {
  if (testLocales?.has(locale)) {
    return testLocales.direction(locale) ?? 'ltr';
  }
  return RTL_LANGUAGES.includes(language) ? 'rtl' : 'ltr';
}

const PLACEHOLDER = /\{(\w+)\}/g;

function substitute(template: string, values?: MessageValues): string {
  return template.replace(PLACEHOLDER, (match, name: string) =>
    values && Object.hasOwn(values, name) ? String(values[name]) : match,
  );
}

/**
 * Return the text of a key in the UI locale, else the English text, else the key.
 * Replace the {name} placeholders with the values. The values are not translated.
 */
export function t(key: string, values?: MessageValues): string {
  const template = catalog[key] ?? en[key] ?? key;
  return substitute(testLocales?.has(locale) ? testLocales.transform(template, locale) : template, values);
}

/** Set the lang and dir attributes of the document. Call this one time at start. */
export function applyLocaleToDocument(): void {
  document.documentElement.lang = locale;
  document.documentElement.dir = direction();
}
