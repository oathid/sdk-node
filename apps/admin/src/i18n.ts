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

  // The configuration resources (oathid/sdk-node#14, part A)
  'api.changed': 'The item changed after you opened it.',
  'nav.themes': 'Themes',
  'nav.riskPolicy': 'Risk policy',
  'nav.flowDefinitions': 'Flow definitions',
  'nav.webhooks': 'Webhooks',
  'col.appliesTo': 'Applies to',
  'col.darkColors': 'Dark colors',
  'col.description': 'Description',
  'col.enabled': 'Enabled',
  'col.eventTypes': 'Event types',
  'col.flowType': 'Flow',
  'col.methods': 'Methods',
  'col.url': 'URL',
  'list.themes.loading': 'Loading themes.',
  'list.themes.error': 'Cannot load the themes.',
  'list.themes.empty': 'No themes found. The UIs use the built-in theme.',
  'list.themes.count': 'Showing {count} themes.',
  'list.themes.loadMore': 'Load more themes',
  'list.themes.loadingMore': 'Loading more themes.',
  'list.themes.moreError': 'Cannot load more themes.',
  'list.webhooks.loading': 'Loading webhooks.',
  'list.webhooks.error': 'Cannot load the webhooks.',
  'list.webhooks.empty': 'No webhooks found.',
  'list.webhooks.count': 'Showing {count} webhooks.',
  'list.webhooks.loadMore': 'Load more webhooks',
  'list.webhooks.loadingMore': 'Loading more webhooks.',
  'list.webhooks.moreError': 'Cannot load more webhooks.',

  // Updates of a configuration resource
  'edit.save': 'Save changes',
  'edit.saving': 'Saving changes',
  'edit.saved': 'The changes are saved.',
  'edit.notSaved': 'The changes are not saved.',
  'edit.conflict.title': 'Another person or process changed this item after you opened it.',
  'edit.conflict.notSaved': 'Your changes are not saved. They stay in the form until you reload the item.',
  'edit.conflict.reloadText':
    'Reload the current version of the item to continue. The reload replaces the values in the form, thus your changes are lost. Copy your changes first if you need them.',
  'edit.conflict.reloadFailed': 'The reload failed: {title}',
  'edit.noVersion.title': 'The server did not give the version of this item.',
  'edit.noVersion.text':
    'The app sends the version (the ETag header) with each change, thus it does not overwrite the change of a different person. If the problem stays after the reload, a proxy can remove the ETag header. Tell the operator.',
  'edit.reload': 'Reload the current version',
  'edit.reloading': 'Reloading',
  'edit.reloaded': 'The current version is loaded. Make your changes again, then save them.',
  'edit.deleteFailed': 'The item is not deleted.',

  // Themes
  'themes.title': 'Themes',
  'themes.create': 'Create theme',
  'themes.lead': 'A theme sets the colors, the logo, the texts and the languages of the user-facing UIs, for the tenant or for one client.',
  'themes.caption': 'Themes',
  'themes.tenantDefault': 'All clients (default theme of the tenant)',
  'theme.title': 'Theme',
  'theme.pageTitle': 'Theme {name}',
  'theme.loading': 'Loading the theme.',
  'theme.error': 'Cannot load the theme.',
  'theme.edit': 'Edit the theme',
  'theme.legalLinks': 'Legal links',
  'theme.deleteHeading': 'Delete the theme',
  'theme.deleteText': 'After the delete, the UIs use the default theme of the tenant, or the built-in theme.',
  'theme.deleteQuestion': 'Delete the theme {name}? You cannot undo the delete.',
  'theme.delete': 'Delete theme',
  'theme.deleting': 'Deleting theme',
  'theme.deleted': 'The theme is deleted.',
  'theme.backToList': 'Go to the list of themes',
  'themeNew.title': 'Create a theme',
  'themeNew.lead': 'Leave a field empty to use the built-in value of the UIs.',
  'themeNew.formHeading': 'Theme details',
  'themeNew.submit': 'Create theme',
  'themeNew.busy': 'Creating theme',
  'themeNew.created': 'The theme is created.',
  'themeNew.open': 'Open the theme',
  'themeNew.another': 'Create another theme',
  'themeForm.clientHint': 'Leave empty for the default theme of the tenant. Type a client ID for the theme of one client.',
  'themeForm.lightColors': 'Light colors',
  'themeForm.darkColors': 'Dark colors',
  'themeForm.lightHint': 'The colors of the light mode. Type each color as #rgb or #rrggbb. An empty field has the built-in color.',
  'themeForm.darkHint':
    'The colors of the dark mode. Type each color as #rgb or #rrggbb. If all fields are empty, the theme has no dark colors, and the UIs use the built-in dark colors.',
  'themeForm.builtIn': 'Built-in: {value}',
  'themeForm.otherTokens': 'Other tokens',
  'themeForm.otherTokensHint': 'The tokens that are not colors, for example the fonts and the radius. Type one token on each line, in the form name: value. Example: {example}',
  'themeForm.logoUrl': 'Logo URL',
  'themeForm.logoHint': 'The full URL of the logo image. Leave empty to show the OathID logo.',
  'themeForm.languages': 'Languages',
  'themeForm.languagesHint': 'The languages that the UIs offer, as language tags. Separate them with commas. Example: {example}',
  'themeForm.texts': 'Text overrides',
  'themeForm.textsHint': 'A JSON object. Each member is a language tag, and its value is an object of message keys and texts. Example: {example}',
  'themeForm.error.nameMissing': 'Type a name.',
  'themeForm.error.color': 'Type a color as #rgb or #rrggbb, for example #1d4ed8.',
  'themeForm.error.tokenLine': 'Type each token in the form name: value. This line is not correct: {line}',
  'themeForm.error.tokenIsColor': 'Type {name} in the field of the light colors.',
  'themeForm.error.tokenTwice': 'The token {name} is on more than one line.',
  'themeForm.error.url': 'Type a full URL that starts with https:// or http://.',
  'themeForm.error.language': 'This value is not a language tag: {tag}',
  'themeForm.error.textsJson': 'The text is not valid JSON.',
  'themeForm.error.textsShape': 'Type a JSON object of languages. Each language must have an object of message keys and texts.',
  'themePreview.heading': 'Preview',
  'themePreview.lead': 'The preview shows a sign-in card with the values of the form. It changes when you type.',
  'themePreview.lowContrast': 'The preview cannot show these colors, because some color pairs do not have the contrast of WCAG 2.2 level AA. The Admin API refuses them:',
  'themePreview.title': 'Sign in',
  'themePreview.hint': 'Use your email address or a passkey.',
  'themePreview.label': 'Email address',
  'themePreview.error': 'Type a valid email address.',
  'themePreview.button': 'Continue',
  'themePreview.link': 'Use a different method',
  'themePreview.success': 'We sent a code to your email address.',
  'themePreview.footer': 'Protected by your organization.',
  'themePreview.privacy': 'Privacy policy',

  // Risk policy
  'riskPolicy.title': 'Risk policy',
  'riskPolicy.lead':
    'The risk engine counts the flow submits and the incorrect codes. When a count gets to a threshold, the engine delays or blocks the request. The strongest action wins.',
  'riskPolicy.loading': 'Loading the risk policy.',
  'riskPolicy.error': 'Cannot load the risk policy.',
  'riskPolicy.edit': 'Edit the risk policy',
  'riskPolicy.ip_velocity.legend': 'Flow submits from one IP address',
  'riskPolicy.ip_velocity.hint': 'The rule ip_velocity counts the flow submits from one IP address in the window.',
  'riskPolicy.identifier_velocity.legend': 'Flow submits for one identifier',
  'riskPolicy.identifier_velocity.hint':
    'The rule identifier_velocity counts the flow submits for one identifier. It only delays a submit that can sign in, thus nobody can stop the sign-ins of the owner.',
  'riskPolicy.ip_identifiers.legend': 'Different identifiers from one IP address',
  'riskPolicy.ip_identifiers.hint': 'The rule ip_identifiers counts the different identifiers from one IP address in the window.',
  'riskPolicy.code_guessing.legend': 'Incorrect email codes and new codes',
  'riskPolicy.code_guessing.hint': 'The rule code_guessing blocks the email codes of a source after too many incorrect codes. It never locks an identifier.',
  'riskPolicy.windowSeconds': 'Window (seconds)',
  'riskPolicy.delayThreshold': 'Delay from',
  'riskPolicy.delayThresholdHint': 'From this count in the window, the action is delay.',
  'riskPolicy.blockThreshold': 'Block from',
  'riskPolicy.blockThresholdHint': 'From this count in the window, the action is block.',
  'riskPolicy.maxFailures': 'Maximum incorrect codes',
  'riskPolicy.maxFailuresHint': 'The incorrect codes from one IP address before the block.',
  'riskPolicy.lockSeconds': 'Block time (seconds)',
  'riskPolicy.lockSecondsHint': 'The window of the count, and the time of the block.',
  'riskPolicy.freeCodes': 'Codes without a wait',
  'riskPolicy.freeCodesHint': 'The codes for one identifier in 24 hours without a wait. Leave empty for the default.',
  'riskPolicy.maxCodeWait': 'Maximum wait for a new code (seconds)',
  'riskPolicy.maxCodeWaitHint': 'From 0 to 86400. 0 gives no wait. Leave empty for the default.',
  'riskPolicy.delayMs': 'Delay (milliseconds)',
  'riskPolicy.delayMsHint': 'The time that the action delay adds to a response, from 0 to 10000.',
  'riskPolicy.error.missing': 'Type a whole number.',
  'riskPolicy.error.min': 'Type a whole number of {min} or more.',
  'riskPolicy.error.range': 'Type a whole number from {min} to {max}.',

  // Flow definitions
  'flowDefinitions.title': 'Flow definitions',
  'flowDefinitions.lead': 'A flow definition sets the methods of a flow type and the steps that the flow can add.',
  'flowDefinitions.loading': 'Loading the flow definitions.',
  'flowDefinitions.error': 'Cannot load the flow definitions.',
  'flowDefinitions.caption': 'Flow definitions',
  'flowDefinitions.notLoaded': 'Cannot load',
  'flowDefinition.title': 'Flow definition: {name}',
  'flowDefinition.pageTitle': 'Flow definition {name}',
  'flowDefinition.loading': 'Loading the flow definition.',
  'flowDefinition.error': 'Cannot load the flow definition.',
  'flowDefinition.edit': 'Edit the flow definition',
  'flowDefinition.enabled': 'Enabled',
  'flowDefinition.enabledHint': 'A flow that is not enabled cannot start.',
  'flowDefinition.methods': 'Methods',
  'flowDefinition.methodsHint': 'Select the methods of the flow. The UI shows the selected methods in this sequence.',
  'flowDefinition.moveUp': 'Move {method} up',
  'flowDefinition.moveDown': 'Move {method} down',
  'flowDefinition.registrationEnabled': 'Start a registration for an unknown identifier',
  'flowDefinition.registrationEnabledHint': 'If you clear this option, an unknown identifier cannot sign up in the sign-in flow.',
  'flowDefinition.passkeyEnrollment': 'Passkey after a registration',
  'flowDefinition.passkeyEnrollment.unset': 'Not set: the built-in behavior',
  'flowDefinition.passkeyEnrollment.offer': 'Offer a passkey',
  'flowDefinition.passkeyEnrollment.skip': 'Do not offer a passkey',
  'flowDefinition.schemaId': 'Identity schema ID',
  'flowDefinition.schemaIdHint': 'The schema of the new identities. Leave empty for the default schema.',
  'flowDefinition.error.methodsMissing': 'Select one method or more.',
  'flowDefinition.error.schemaId': 'A schema ID has no spaces.',
  'flowType.sign_in': 'Sign-in',
  'flowType.registration': 'Registration',
  'flowType.verification': 'Verification',
  'flowType.recovery': 'Recovery',
  'flowType.settings': 'Settings',
  'flowMethod.passkey': 'Passkey',
  'flowMethod.email_code': 'Email code',
  'flowMethod.security_key': 'Security key',
  'flowMethod.totp': 'Authenticator app (TOTP)',
  'flowMethod.recovery_code': 'Recovery code',

  // Webhooks
  'webhooks.title': 'Webhooks',
  'webhooks.create': 'Create webhook',
  'webhooks.lead': 'A webhook sends the events of this tenant to a URL. Each request has a Standard Webhooks signature.',
  'webhooks.caption': 'Webhooks',
  'webhooks.eventCount': '{count} event types',
  'webhook.title': 'Webhook',
  'webhook.pageTitle': 'Webhook {name}',
  'webhook.loading': 'Loading the webhook.',
  'webhook.error': 'Cannot load the webhook.',
  'webhook.edit': 'Edit the webhook',
  'webhook.testHeading': 'Test event',
  'webhook.testText': 'Send the event oathid.webhook.test to this webhook only. The event goes to the outbox, and the server sends it soon.',
  'webhook.test': 'Send a test event',
  'webhook.testSending': 'Sending test event',
  'webhook.testSent': 'The test event {id} is in the outbox.',
  'webhook.testFailed': 'The test event is not sent.',
  'webhook.deleteHeading': 'Delete the webhook',
  'webhook.deleteText': 'After the delete, OathID sends no more events to this URL.',
  'webhook.deleteQuestion': 'Delete the webhook for {url}? You cannot undo the delete.',
  'webhook.delete': 'Delete webhook',
  'webhook.deleting': 'Deleting webhook',
  'webhook.deleted': 'The webhook is deleted.',
  'webhook.backToList': 'Go to the list of webhooks',
  'webhookNew.title': 'Create a webhook',
  'webhookNew.lead': 'After you create the webhook, the API shows its signing secret one time.',
  'webhookNew.formHeading': 'Webhook details',
  'webhookNew.submit': 'Create webhook',
  'webhookNew.busy': 'Creating webhook',
  'webhookNew.created': 'The webhook is created.',
  'webhookNew.open': 'Open the webhook',
  'webhookNew.another': 'Create another webhook',
  'webhookNew.secretCopyNow': 'Copy the signing secret now.',
  'webhookNew.secretOnce': ' You cannot see it again. Your endpoint uses it to verify the signature of each request.',
  'webhookNew.secretCopy': 'Copy secret',
  'webhookNew.secretCopied': 'The secret is copied.',
  'webhookNew.secretNotCopied': 'The browser did not copy the secret. Select the text and copy it.',
  'webhookForm.url': 'URL',
  'webhookForm.urlHint': 'The endpoint that gets the events, for example https://hooks.example.com/oathid.',
  'webhookForm.eventTypes': 'Event types',
  'webhookForm.eventTypesHint': 'Select the events that the webhook gets.',
  'webhookForm.enabled': 'Enabled',
  'webhookForm.enabledHint': 'A webhook that is not enabled gets no events.',
  'webhookForm.description': 'Description',
  'webhookForm.error.urlMissing': 'Type a URL.',
  'webhookForm.error.url': 'Type a full URL that starts with https:// or http://.',
  'webhookForm.error.eventTypes': 'Select one event type or more.',
  'eventType.oathid.identity.created': 'An identity is created.',
  'eventType.oathid.identity.updated': 'An identity is changed.',
  'eventType.oathid.identity.deleted': 'An identity is deleted.',
  'eventType.oathid.credential.added': 'A credential is added.',
  'eventType.oathid.credential.removed': 'A credential is removed.',
  'eventType.oathid.session.created': 'A session starts.',
  'eventType.oathid.session.revoked': 'A session is revoked.',
  'eventType.oathid.flow.completed': 'A flow is completed.',
  'eventType.oathid.flow.failed': 'A flow fails.',
  'eventType.oathid.risk.decision': 'The risk engine makes a decision.',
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
