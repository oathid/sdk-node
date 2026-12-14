- In a browser without WebAuthn, the screens do not tell the person to use a passkey. The
  `passkey_enroll` step tells that this browser cannot use passkeys, and gives "Continue" as
  the next action. The banner of `email_code_locked` tells the person to try again after
  some time, or to recover the account.
- A theme with translated texts must also translate the new keys `info.passkey_unsupported`,
  `info.recovery.passkey_unsupported`, `error.email_code_locked.no_passkey` and
  `error.email_code_locked.wait`.
