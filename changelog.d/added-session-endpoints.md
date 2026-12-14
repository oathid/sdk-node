- `@oathid/flow` has `listSessions()` (`GET /v1/sessions`), `revokeSession()`
  (`DELETE /v1/sessions/{session_id}`) and `exportData()` (`GET /v1/session/export`).
  The errors `CsrfInvalidError` and `ReauthenticationRequiredError` are new. The copy of
  the contract in `openapi/` has the session endpoints (oathid/oathid `3ccce9b`).
  `signOut()` and `revokeSession()` send the `csrf_token` of `GET /v1/session` in the
  `X-OathID-CSRF` header. A custom UI must also send this header after the server makes
  it necessary.
