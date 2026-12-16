import type { Label, Theme } from '@oathid/flow';

/**
 * The English default texts of the UI, by label key.
 * The server also sends an English text with each label. This table is for the
 * texts that the UI shows itself, and for labels without a text.
 */
export const DEFAULT_TEXTS: Readonly<Record<string, string>> = {
  /* The label and message keys of the Flow API (release 0.1), with the English texts of the server. */
  'field.identifier': 'Email address',
  'field.name': 'Name',
  'field.code': 'Code',
  'button.passkey': 'Sign in with a passkey',
  'button.email_code': 'Email me a code',
  'button.resend': 'Send a new code',
  'button.passkey_create': 'Add a passkey',
  'button.skip': 'Not now',
  'info.code_sent': 'We sent a code to {address}.',
  'info.passkey_offer': 'Add a passkey to sign in faster next time.',
  'error.identifier_invalid': 'Enter a valid email address.',
  'error.name_invalid': 'Enter a name of 200 characters or fewer.',
  'error.code_invalid': 'The code is not correct.',
  'error.code_expired': 'The code expired. Ask for a new code.',
  'error.resend_limit': 'You cannot get a new code now. Try again later.',
  /* The wait before a new code for one identifier (oathid/oathid#14). The context has `minutes`. */
  'error.code_wait': 'Wait {minutes} minutes before you ask for a new code.',
  'error.passkey_invalid': 'The passkey is not valid. Try again.',
  'error.registration_failed': 'The registration failed. Try again later.',
  'error.registration_denied': 'The registration is not permitted.',
  'error.token_denied': 'The token issue is not permitted.',
  /* The label keys of the image node (Flow API 1.0). */
  'image.default': 'Image from the server',
  'image.totp_qr': 'QR code with the key for the authenticator app',
  'label.totp_secret': 'Setup key',
  /* The label key of the redirect node (Preview 3). The context has `name`, the name of the connection. */
  'button.connection': 'Continue with {name}',
  /* The text of a redirect node without a label and without a provider preset. Only the UI shows it. */
  'button.connection_default': 'Continue with single sign-on',
  /* The keys of the consent step of a third-party client (Flow API, Preview 2). */
  'info.consent_request': '{client_name} wants access to your account.',
  'scope.openid': 'Your account ID',
  'scope.profile': 'Your name and profile',
  'scope.email': 'Your email address',
  'scope.phone': 'Your phone number',
  'scope.offline_access': 'Access when you do not use the app',
  'scope.custom': 'Access to {scope}',
  'button.accept': 'Allow',
  'button.deny': 'Deny',
  /* The label keys of the recovery flow (Flow API, Preview 2). */
  'button.use_recovery_code': 'Use a recovery code',
  'field.recovery_code': 'Recovery code',
  /* The button action=back of the step recovery_code (oathid/oathid#151). The UI key for its own "Back" button is button.back. */
  'button.use_other_method': 'Use a different method',
  'info.recovery_passkey_offer': 'Your account is recovered. Add a passkey to sign in next time.',
  /* The label and message keys of the second factors, the recovery codes and step-up (Flow API, Preview 2). */
  'info.second_factor': 'Confirm the sign-in with a second method.',
  'button.security_key': 'Use a passkey or a security key',
  'field.totp_code': 'Code from the authenticator app',
  'info.recovery_codes': 'Keep these recovery codes in a safe place. Each code works one time.',
  'button.recovery_codes_saved': 'I saved the codes',
  'info.recovery_codes_shown': 'OathID showed the codes one time. If you did not save them, make new codes.',
  'info.step_up': 'Confirm that it is you to continue.',
  'button.back_to_app': 'Back to the app',
  'button.cancel': 'Cancel',
  'error.acr_unavailable':
    'You cannot confirm the sign-in at the level that the app asks for. Add a passkey or an authenticator app in your account settings.',
  /*
   * The passwords and the SMS codes (Flow API, Preview 3). The hints and the length error
   * have `min` and `max` in their context. `link.forgot_password` and `button.password_show`
   * are texts that only the UI shows. `title.account.password` is the heading of the
   * account page.
   */
  'field.identifier_phone': 'Phone number',
  'field.identifier_any': 'Email address or phone number',
  'hint.identifier_phone': 'Use the international format, for example +44 20 7946 0000.',
  'error.phone_invalid': 'Enter the phone number in the international format, for example +44 20 7946 0000.',
  'error.identifier_any_invalid': 'Enter a valid email address or phone number.',
  'error.phone_country': 'You cannot use a phone number from this country.',
  'button.password': 'Sign in with a password',
  'button.password_register': 'Register with a password',
  'button.sms_code': 'Text me a code',
  'field.password': 'Password',
  'field.new_password': 'New password',
  'hint.password_length': 'Use {min} to {max} characters.',
  'error.password_invalid': 'The identifier or the password is not correct.',
  'error.sign_in_unavailable': 'You cannot sign in at this time. Try again later.',
  'error.password_length': 'Use {min} to {max} characters.',
  'error.password_breached': 'This password is in a list of breached passwords. Use a different password.',
  'error.password_identifier': 'Do not use your email address or phone number in the password.',
  'button.password_set': 'Set a password',
  'button.password_change': 'Change the password',
  'success.password_saved': 'The password is saved.',
  'link.forgot_password': 'Forgot your password?',
  'button.password_show': 'Show the password',
  'title.account.password': 'Password',
  /*
   * The magic links (Flow API, Preview 3). The link page shows `info.link_confirm` with the
   * masked address of the server, and `button.link_continue`. The sign-in page shows
   * `error.link_expired` after a link that is not valid.
   */
  'button.magic_link': 'Email me a sign-in link',
  'info.link_sent': 'We sent a sign-in link and a code to {address}.',
  'info.link_confirm': 'Sign in as {address} on this device?',
  'button.link_continue': 'Continue the sign-in',
  'error.link_expired': 'The sign-in link is not valid. It expired, or someone used it. Start the sign-in again.',
  /*
   * The linked accounts of the account page (Flow API, Preview 3, the group `connection` of
   * the step `settings`). The context has `name`, the name of the connection. The keys
   * `button.connection_link` and `success.connection_linked` are in the block of the upstream
   * sign-in. `title.account.connection` is a heading that only the UI shows.
   */
  'error.connection_linked_other': 'This {name} account belongs to a different account.',
  'title.account.connection': 'Linked accounts',
  /* The label keys of the logout flow (Flow API, Preview 2). */
  'info.logout_request': 'Do you want to sign out?',
  'info.logout_client': '{client_name} asks to sign you out.',
  'button.logout': 'Sign out',
  /* The texts of the logout screen that the UI shows itself. */
  'title.logout': 'Sign out',
  'status.complete.logout.signed_out': 'You are signed out.',
  'status.complete.logout.redirect': 'You are still signed in.',
  'link.account': 'Go to your account',
  'link.home': 'Go to the start page',
  'error.logout.flow_expired': 'This page expired. Go back to the app and sign out again.',
  'error.logout.flow_not_found': 'This link is not correct, or it expired. Go back to the app and sign out again.',
  'error.logout.flow_failed': 'The sign-out failed. Go back to the app and try again.',
  /*
   * The upstream sign-in (Flow API, Preview 3): the step messages of the step identifier after
   * the return from a provider, the steps connection, profile and link_connection. The context
   * has `name`, the name of the connection. `info.connection_link` also has `account`.
   */
  'error.connection_failed': 'The sign-in with {name} did not complete. Try again or use a different method.',
  'error.connection_account_exists': 'An account with this email address exists. Sign in with a different method.',
  'info.connection_link_hint': 'Sign in with your other method. Then you can link {name}.',
  'error.connection_unavailable': 'This app cannot open the sign-in of your organization.',
  'error.connection_traits_missing': '{name} did not give the data that your account must have.',
  'info.connection_domain': 'Your organization uses {name} for the sign-in.',
  'button.change_identifier': 'Use a different email address',
  'info.profile': 'Complete your profile to continue.',
  'info.connection_link': 'Link the {name} account {account} to your account? Then you can sign in with {name}.',
  'button.connection_link': 'Link {name}',
  'success.connection_linked': '{name} is linked.',
  /* The texts that the UI shows itself. */
  'title.sign_in': 'Sign in',
  'title.registration': 'Register',
  'title.verification': 'Verification',
  'title.recovery': 'Account recovery',
  'title.consent': 'Give access to an app',
  'title.settings': 'Your account',
  'title.step_up': 'Confirm that it is you',
  'title.flow': 'Sign in',
  'title.error': 'An error occurred',
  'button.continue': 'Continue',
  'button.passkey.sign_in': 'Sign in with a passkey',
  'button.passkey.create': 'Add a passkey',
  'button.start_again': 'Start again',
  'button.try_again': 'Try again',
  'button.back': 'Back',
  'link.recovery': 'Cannot sign in? Recover your account',
  'button.copy': 'Copy',
  'button.copy_all': 'Copy all',
  'label.image_value': 'If you cannot scan the image, type this key',
  'status.copied': 'The text is copied.',
  'error.copy_failed': 'The browser did not copy the text. Select the text, then copy it.',
  'status.loading': 'The page loads.',
  'status.busy': 'Wait.',
  'status.complete.session': 'You are signed in.',
  'status.complete.default': 'The step is complete.',
  'status.redirect': 'The app opens. If it does not open, select Continue.',
  'error.flow_expired': 'This page expired. Start again.',
  'error.flow_failed': 'This attempt failed. Start again.',
  'error.flow_not_found': 'This link is not correct, or it expired. Start again.',
  'error.flow_missing': 'The link is not complete. Go back to the app and try again.',
  'error.rate_limited': 'Too many attempts. Wait, then try again.',
  'error.rate_limited.seconds.one': 'Too many attempts. Wait {seconds} second, then try again.',
  'error.rate_limited.seconds.other': 'Too many attempts. Wait {seconds} seconds, then try again.',
  'error.email_code_locked':
    'Too many incorrect codes for this email address. Sign in with a passkey, or try again after some time.',
  /* The texts for a browser without WebAuthn. They do not tell the person to use a passkey. */
  'error.email_code_locked.no_passkey':
    'Too many incorrect codes for this email address. Try again after some time, or recover your account.',
  'error.email_code_locked.wait': 'Too many incorrect codes for this email address. Try again after some time.',
  'info.passkey_unsupported': 'This browser cannot use passkeys. You can add a passkey on a different device.',
  'info.security_key_unsupported':
    'This browser cannot use security keys. You can add a security key on a different device.',
  'info.recovery.passkey_unsupported':
    'Your account is recovered. This browser cannot use passkeys. You can add a passkey on a different device.',
  'error.network': 'The server is not available. Make sure that you have a network connection, then try again.',
  'error.passkey_cancelled': 'The passkey request stopped. Try again, or use a different method.',
  'error.passkey_unsupported': 'This browser cannot use passkeys. Use a different method.',
  'error.passkey_exists': 'This device has a passkey for this account.',
  'error.passkey_security': 'The browser refused the passkey for this site.',
  'error.passkey_failed': 'The passkey did not operate. Try again, or use a different method.',
  'error.unknown': 'An error occurred. Try again.',
  'error.access_denied': 'You did not give access to the app.',
  'error.page.description': 'Go back to the app and try again. If the error occurs again, tell your support team the trace ID.',
  'label.trace_id': 'Reference',
  'label.code': 'Code',
  'label.required': 'required',
  'label.legal_links': 'Legal information',
  'status.complete.signed_out': 'You are signed out.',
  'status.complete.settings.signed_out': 'Your account is deleted.',
  /* The settings flow (the Flow API contract of Preview 2). */
  'field.new_email': 'New email address',
  'field.confirm_delete': 'I want to delete my account',
  'button.save': 'Save',
  'button.change_email': 'Change the email address',
  'button.remove': 'Remove',
  'button.security_key_create': 'Add a security key',
  'button.totp_add': 'Add an authenticator app',
  'button.recovery_codes_new': 'Make new recovery codes',
  'button.revoke': 'Revoke',
  'button.delete_account': 'Delete the account',
  'button.delete': 'Delete',
  'button.done': 'Done',
  'info.credential': '{name}, added on {created_at}',
  'info.recovery_codes_left': '{count} recovery codes are left.',
  'info.consent': '{client_name} has access to: {scopes}',
  'info.delete_account': 'You can delete your account and all its data.',
  'info.delete_warning': 'OathID deletes your account and all its data. You cannot undo this.',
  'success.profile_saved': 'The profile is saved.',
  'success.email_changed': 'The email address is changed.',
  'success.credential_added': 'The credential is added.',
  'success.credential_removed': 'The credential is removed.',
  'success.consent_revoked': 'The consent is revoked.',
  'error.last_method': 'You cannot remove your last sign-in method.',
  'error.traits_invalid': 'The value is not correct.',
  'error.email_taken': 'You cannot use this email address.',
  'error.confirm_required': 'Select the box to confirm.',
  /* The account page: the texts that the UI shows itself. */
  'title.account': 'Your account',
  'title.account.deleted': 'Account deleted',
  'title.account.profile': 'Profile',
  'title.account.email': 'Email address',
  'title.account.passkey': 'Passkeys',
  'title.account.security_key': 'Security keys',
  'title.account.totp': 'Authenticator app',
  'title.account.recovery_codes': 'Recovery codes',
  'title.account.consent': 'Apps with access',
  'title.account.delete': 'Delete your account',
  'title.account.sessions': 'Sessions',
  'title.account.export': 'Your data',
  'info.account.export': 'Download a copy of the data of your account as a JSON file.',
  'button.account.export': 'Download your data',
  'status.account.export': 'The download of your data starts.',
  'error.account.export': 'The download of your data did not start. Try again.',
  'status.account.saved': 'The change is saved.',
  'status.account.signed_out': 'You are signed out.',
  'status.account.sign_in_required': 'Sign in to see your account.',
  'button.sign_in': 'Sign in',
  'status.sessions.loading': 'The sessions load.',
  'text.sessions.empty': 'No session is active.',
  'error.sessions.load': 'The list of sessions did not load. Try again.',
  'button.sessions.more': 'Show more',
  'button.session.revoke': 'Revoke',
  'button.session.sign_out': 'Sign out',
  'status.session.revoked': 'The session is ended.',
  'status.session.not_found': 'The session was ended before.',
  'error.session.revoke': 'The session did not end. Try again.',
  'label.session.current': 'This device',
  'label.session.device': '{browser} on {os}',
  'label.session.device_unknown': 'Unknown device',
  'label.session.methods': 'Signed in with: {methods}',
  'label.session.signed_in': 'Signed in: {time}',
  'label.session.last_used': 'Last used: {time}',
  'label.session.ip': 'IP address',
  /* The known devices of the account page (GET /v1/devices). */
  'title.account.devices': 'Known devices',
  'info.account.devices':
    'A known device is a browser where you signed in. Other browsers do not use its limits for sign-in codes. Thus you can sign in with a known device also during an attack on your email address. Revoke each device that you do not use.',
  'status.devices.loading': 'The devices load.',
  'text.devices.empty': 'No device is known.',
  'error.devices.load': 'The list of devices did not load. Try again.',
  'button.devices.more': 'Show more',
  'button.device.revoke': 'Revoke',
  'status.device.revoked': 'The device is revoked.',
  'status.device.revoked_current': 'This browser is not a known device. You stay signed in.',
  'status.device.not_found': 'The device was revoked before, or it expired.',
  'error.device.revoke': 'The device is not revoked. Try again.',
  'label.device.current': 'This browser',
  'label.device.added': 'Added: {time}',
  'label.device.last_used': 'Last used: {time}',
  'info.device.revoke_current':
    'Revoke the known device of this browser? You stay signed in. Until you sign in again, this browser uses the shared limits for the sign-in codes of your email address.',
  'button.device.revoke_current': 'Revoke this browser',
  /* The authentication methods of a session (RFC 8176). */
  'amr.hwk': 'Passkey or security key',
  'amr.swk': 'Software key',
  'amr.user': 'Device unlock',
  'amr.otp': 'One-time code',
  'amr.sms': 'Text message code',
  'amr.pwd': 'Password',
  'amr.pin': 'PIN',
  'amr.mfa': 'Two or more methods',
  'amr.fpt': 'Fingerprint',
  'amr.face': 'Face recognition',
  'amr.pop': 'Proof of possession of a key',
};

/** Translation files by language, then by label key. Release 0.1 has English only. */
export const TRANSLATIONS: Record<string, Record<string, string>> = {
  en: { ...DEFAULT_TEXTS },
};

/* The right-to-left scripts of the languages that a UI can get. */
const RTL_LANGUAGES = new Set(['ar', 'arc', 'dv', 'fa', 'ha', 'he', 'khw', 'ks', 'ku', 'ps', 'sd', 'ur', 'yi']);

/**
 * Test locales, for example the pseudo-locales of the tests (record 0020). A test or a
 * development build registers them. The published package contains none.
 */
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

/** Return true if the locale is a registered test locale. */
export function isTestLocale(locale: string | undefined | null): boolean {
  return !!locale && !!testLocales?.has(locale);
}

/** Return the text direction of a locale. */
export function localeDirection(locale: string | undefined): 'ltr' | 'rtl' {
  const lower = (locale ?? '').toLowerCase();
  if (isTestLocale(lower)) {
    return testLocales!.direction(lower) ?? 'ltr';
  }
  return RTL_LANGUAGES.has(lower.split('-')[0] ?? '') ? 'rtl' : 'ltr';
}

/** Return the key of the plural form for a count, for example `error.x.one` (Intl.PluralRules). */
export function pluralKey(base: string, count: number, locale: string): string {
  let category: string;
  try {
    category = new Intl.PluralRules(isTestLocale(locale) ? 'en' : locale).select(count);
  } catch {
    category = new Intl.PluralRules('en').select(count);
  }
  return `${base}.${category in { one: 1, other: 1 } ? category : 'other'}`;
}

/** Format a number for a locale (Intl.NumberFormat). */
export function formatNumber(value: number, locale: string): string {
  try {
    return new Intl.NumberFormat(isTestLocale(locale) ? 'en' : locale).format(value);
  } catch {
    return String(value);
  }
}

/** Put the values of `context` into the `{name}` placeholders of a text. */
export function interpolate(text: string, context?: Record<string, unknown>): string {
  if (!context) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(context, name) ? String(context[name]) : match,
  );
}

export interface TranslatorOptions {
  /** The language of the page, for example `en` or `fr-CA`. */
  lang?: string;
  /** Text overrides from the theme document. */
  overrides?: Theme['texts'];
  /** More translation files. */
  translations?: Record<string, Record<string, string>>;
}

export type Translate = (label: Label | string | undefined, context?: Record<string, unknown>) => string;

function overridesFor(lang: string, overrides: Theme['texts']): Record<string, string> {
  const out: Record<string, string> = {};
  if (!overrides) {
    return out;
  }
  const base = lang.split('-')[0] ?? lang;
  for (const [key, value] of Object.entries(overrides)) {
    if (typeof value === 'string') {
      out[key] = value;
    }
  }
  for (const code of [base, lang]) {
    const forLang = overrides[code];
    if (forLang && typeof forLang === 'object') {
      Object.assign(out, forLang);
    }
  }
  return out;
}

/**
 * Make a translate function.
 *
 * The sequence for a label is: the theme override, the translation file of the
 * language (not for English), the text from the server, the English default, and the key.
 */
export function createTranslator(options: TranslatorOptions = {}): Translate {
  const lang = (options.lang || 'en').toLowerCase();
  const base = lang.split('-')[0] ?? lang;
  const all = { ...TRANSLATIONS, ...options.translations };
  const file = base === 'en' ? undefined : { ...all[base], ...all[lang] };
  const overrides = overridesFor(lang, options.overrides);

  return (label, context) => {
    if (label === undefined) {
      return '';
    }
    const key = typeof label === 'string' ? label : label.key;
    const serverText = typeof label === 'string' ? undefined : label.text;
    const values = context ?? (typeof label === 'string' ? undefined : label.context);
    const text = overrides[key] ?? file?.[key] ?? serverText ?? DEFAULT_TEXTS[key] ?? key;
    return interpolate(isTestLocale(lang) ? testLocales!.transform(text, lang) : text, values);
  };
}
