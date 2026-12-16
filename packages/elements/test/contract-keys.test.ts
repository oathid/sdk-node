import { describe, expect, it } from 'vitest';
import { DEFAULT_TEXTS } from '../src/i18n';

/*
 * The label and message keys of the Flow API contract, with the English texts of the server:
 * release 0.1, Preview 2 and Preview 3 (oathid/oathid internal/flow, and the Preview 2 flow contract for the
 * logout flow). The server sends the English text with each label. The UI shows DEFAULT_TEXTS for a
 * label without a text, and translators start from DEFAULT_TEXTS. Thus each key must have a
 * default text with the same placeholders. Add each new key of the contract to this list.
 */
const CONTRACT_TEXTS: Readonly<Record<string, string>> = {
  /* The upstream sign-in, the step profile and the link of a connection (Preview 3, part B). */
  'button.change_identifier': 'Use a different email address',
  'button.connection_link': 'Link {name}',
  'error.connection_account_exists': 'An account with this email address exists. Sign in with a different method.',
  'error.connection_failed': 'The sign-in with {name} did not complete. Try again or use a different method.',
  'error.connection_traits_missing': '{name} did not give the data that your account must have.',
  'error.connection_unavailable': 'This app cannot open the sign-in of your organization.',
  'info.connection_domain': 'Your organization uses {name} for the sign-in.',
  'info.connection_link': 'Link the {name} account {account} to your account? Then you can sign in with {name}.',
  'info.connection_link_hint': 'Sign in with your other method. Then you can link {name}.',
  'info.profile': 'Complete your profile to continue.',
  'success.connection_linked': '{name} is linked.',
  /* Release 0.1 and Preview 2. */
  'button.accept': 'Allow',
  'button.back_to_app': 'Back to the app',
  'button.cancel': 'Cancel',
  'button.change_email': 'Change the email address',
  'button.continue': 'Continue',
  'button.delete': 'Delete',
  'button.delete_account': 'Delete the account',
  'button.deny': 'Deny',
  'button.done': 'Done',
  'button.email_code': 'Email me a code',
  'button.logout': 'Sign out',
  'button.passkey': 'Sign in with a passkey',
  'button.passkey_create': 'Add a passkey',
  'button.recovery_codes_new': 'Make new recovery codes',
  'button.recovery_codes_saved': 'I saved the codes',
  'button.remove': 'Remove',
  'button.resend': 'Send a new code',
  'button.revoke': 'Revoke',
  'button.save': 'Save',
  'button.security_key': 'Use a passkey or a security key',
  'button.security_key_create': 'Add a security key',
  'button.skip': 'Not now',
  'button.totp_add': 'Add an authenticator app',
  'button.use_recovery_code': 'Use a recovery code',
  /* The button action=back of the step recovery_code (oathid/oathid#151). */
  'button.use_other_method': 'Use a different method',
  'error.acr_unavailable':
    'You cannot confirm the sign-in at the level that the app asks for. Add a passkey or an authenticator app in your account settings.',
  'error.code_expired': 'The code expired. Ask for a new code.',
  'error.code_invalid': 'The code is not correct.',
  'error.code_wait': 'Wait {minutes} minutes before you ask for a new code.',
  'error.confirm_required': 'Select the box to confirm.',
  'error.email_taken': 'You cannot use this email address.',
  'error.identifier_invalid': 'Enter a valid email address.',
  'error.last_method': 'You cannot remove your last sign-in method.',
  'error.name_invalid': 'Enter a name of 200 characters or fewer.',
  'error.passkey_invalid': 'The passkey is not valid. Try again.',
  'error.registration_denied': 'The registration is not permitted.',
  'error.registration_failed': 'The registration failed. Try again later.',
  'error.resend_limit': 'You cannot get a new code now. Try again later.',
  'error.token_denied': 'The token issue is not permitted.',
  'error.traits_invalid': 'The value is not correct.',
  'field.code': 'Code',
  'field.confirm_delete': 'I want to delete my account',
  'field.identifier': 'Email address',
  'field.name': 'Name',
  'field.new_email': 'New email address',
  'field.recovery_code': 'Recovery code',
  'field.totp_code': 'Code from the authenticator app',
  'image.totp_qr': 'QR code with the key for the authenticator app',
  'info.code_sent': 'We sent a code to {address}.',
  'info.consent': '{client_name} has access to: {scopes}',
  'info.consent_request': '{client_name} wants access to your account.',
  'info.credential': '{name}, added on {created_at}',
  'info.delete_account': 'You can delete your account and all its data.',
  'info.delete_warning': 'OathID deletes your account and all its data. You cannot undo this.',
  'info.logout_client': '{client_name} asks to sign you out.',
  'info.logout_request': 'Do you want to sign out?',
  'info.passkey_offer': 'Add a passkey to sign in faster next time.',
  'info.recovery_codes': 'Keep these recovery codes in a safe place. Each code works one time.',
  'info.recovery_codes_left': '{count} recovery codes are left.',
  'info.recovery_codes_shown': 'OathID showed the codes one time. If you did not save them, make new codes.',
  'info.recovery_passkey_offer': 'Your account is recovered. Add a passkey to sign in next time.',
  'info.second_factor': 'Confirm the sign-in with a second method.',
  'info.step_up': 'Confirm that it is you to continue.',
  'label.totp_secret': 'Setup key',
  'scope.custom': 'Access to {scope}',
  'scope.email': 'Your email address',
  'scope.offline_access': 'Access when you do not use the app',
  'scope.openid': 'Your account ID',
  'scope.phone': 'Your phone number',
  'scope.profile': 'Your name and profile',
  'success.consent_revoked': 'The consent is revoked.',
  'success.credential_added': 'The credential is added.',
  'success.credential_removed': 'The credential is removed.',
  'success.email_changed': 'The email address is changed.',
  'success.profile_saved': 'The profile is saved.',
  /* The passwords and the SMS codes (Preview 3, part A). */
  'button.password': 'Sign in with a password',
  'button.password_change': 'Change the password',
  'button.password_register': 'Register with a password',
  'button.password_set': 'Set a password',
  'button.sign_in': 'Sign in',
  'button.sms_code': 'Text me a code',
  'error.identifier_any_invalid': 'Enter a valid email address or phone number.',
  'error.password_breached': 'This password is in a list of breached passwords. Use a different password.',
  'error.password_identifier': 'Do not use your email address or phone number in the password.',
  'error.password_invalid': 'The identifier or the password is not correct.',
  'error.password_length': 'Use {min} to {max} characters.',
  'error.phone_country': 'You cannot use a phone number from this country.',
  'error.phone_invalid': 'Enter the phone number in the international format, for example +44 20 7946 0000.',
  'error.sign_in_unavailable': 'You cannot sign in at this time. Try again later.',
  'field.identifier_any': 'Email address or phone number',
  'field.identifier_phone': 'Phone number',
  'field.new_password': 'New password',
  'field.password': 'Password',
  'hint.identifier_phone': 'Use the international format, for example +44 20 7946 0000.',
  'hint.password_length': 'Use {min} to {max} characters.',
  /* The contract also has keys of texts that only the UI shows. The server sends no node for them. */
  'link.forgot_password': 'Forgot your password?',
  'button.password_show': 'Show the password',
  'success.password_saved': 'The password is saved.',
  /* The magic links (Preview 3, part B). */
  'button.link_continue': 'Continue the sign-in',
  'button.magic_link': 'Email me a sign-in link',
  'error.link_expired': 'The sign-in link is not valid. It expired, or someone used it. Start the sign-in again.',
  'info.link_confirm': 'Sign in as {address} on this device?',
  'info.link_sent': 'We sent a sign-in link and a code to {address}.',
  /* The linked accounts of the account page (Preview 3, part B, the group connection). */
  'error.connection_linked_other': 'This {name} account belongs to a different account.',
};

/*
 * Keys whose default text is different from the server text, with the cause. The placeholders must
 * stay the same.
 */
const DIFFERENT_TEXTS: Readonly<Record<string, string>> = {};

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
}

describe('the default texts of the contract keys', () => {
  it('have a default text for each key of the contract', () => {
    const missing = Object.keys(CONTRACT_TEXTS).filter((key) => typeof DEFAULT_TEXTS[key] !== 'string');
    expect(missing).toEqual([]);
  });

  it('have the placeholders of the server text', () => {
    for (const [key, text] of Object.entries(CONTRACT_TEXTS)) {
      expect(placeholders(DEFAULT_TEXTS[key] ?? ''), key).toEqual(placeholders(text));
    }
  });

  it('have the English text of the server, or a text of the list of exceptions', () => {
    for (const [key, text] of Object.entries(CONTRACT_TEXTS)) {
      expect(DEFAULT_TEXTS[key], key).toBe(DIFFERENT_TEXTS[key] ?? text);
    }
  });

  it('keep button.back as the key of the "Back" button of the UI, not of the recovery_code step', () => {
    expect(CONTRACT_TEXTS['button.back']).toBeUndefined();
    expect(DEFAULT_TEXTS['button.back']).toBe('Back');
    expect(DEFAULT_TEXTS['button.use_other_method']).toBe('Use a different method');
  });

  it('include the wait before a new code, with the value in minutes', () => {
    expect(DEFAULT_TEXTS['error.code_wait']).toBe('Wait {minutes} minutes before you ask for a new code.');
    // The server sends error.resend_limit also with the context value minutes. The text works without it.
    expect(placeholders(DEFAULT_TEXTS['error.resend_limit']!)).toEqual([]);
  });
});
