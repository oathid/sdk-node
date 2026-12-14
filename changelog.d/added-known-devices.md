- `@oathid/flow` has the functions `listDevices()` for `GET /v1/devices` (with `cursor`
  and `limit`) and `revokeDevice(id)` for `DELETE /v1/devices/{device_id}`, and the types
  `DeviceItem` and `DevicePage`. In browser mode, `revokeDevice()` sends the CSRF token of
  the session.
- The account page has the section "Known devices", after the sessions. Each device shows
  its browser, its operating system, the date when OathID added it, and its last use. The
  device of this browser has the label "This browser". A person can revoke each device.
  The page shows a confirmation before it revokes the device of this browser. The session
  stays, and this browser then uses the shared limits for the sign-in codes of the email
  address. If the server has no device endpoints, the page shows no section.
- In a browser without WebAuthn, the section "Passkeys" of the account page tells that
  this browser cannot use passkeys. It also tells this if the person has no passkey.
