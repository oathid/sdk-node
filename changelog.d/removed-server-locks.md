- `@oathid/flow`: `EmailCodeLockedError` is removed. The server does not send the problem
  `email_code_locked`.
- `@oathid/elements`: the banner of the problem `email_code_locked` is removed, with its
  passkey button and its recovery link. `startAgain()` does not accept `banner`.
- `@oathid/elements`: the texts `error.email_code_locked`,
  `error.email_code_locked.no_passkey`, `error.email_code_locked.wait` and
  `error.connection_traits_missing` are removed. A theme can remove its translations of
  these keys.
- Admin app: the identities list has no column "Lock", and the identity page shows no
  lock. The Admin API does not give `Identity.lock`.
