- Admin app: if `GET /admin/v1/me` gives `404`, the app shows an error. The app does not
  show all actions without the role of the API key.
- Admin app: after a `404` of `GET /admin/v1/me`, the sign-in does not send
  `GET /admin/v1/tenants?limit=1`. The sign-in shows the error.
- Admin app: the identity page shows an error in the section of the credentials or of the
  sessions if that list gives `404`. The section does not go away.
- Admin app: if the read of one flow type gives an error, the flow definitions page shows
  the error. The page does not show the other flow types without that flow type.
- Admin app: the connection form uses the value of `button` of the connection as the
  server gives it. A connection without `button` does not get the value `true`.
- `@oathid/elements`: if `GET /v1/devices` gives `404`, `<oathid-account>` shows the error
  of the known devices section. The section does not go away. The section state
  `unavailable` is removed.
- `@oathid/flow`: `FlowClient.session()` gives `null` only for a `401` response. A `404`
  response throws a `ProblemError`.
