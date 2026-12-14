- `@oathid/elements` has the English default texts of three more message keys of the
  server: `error.code_wait` (with the value `{minutes}`), `error.token_denied` and
  `info.recovery_codes_shown`. The default text of `image.totp_qr` is the text of the
  server. A unit test makes sure that each key of the flow contract has a default text
  with the placeholders of the server text.
