- `@oathid/flow` supports the `redirect` node in native mode. `redirectNodes()` gives the
  connections of a step. `connectionStartUrl()` gives a safe start URL for the system
  browser, and can also examine the origin of the issuer. `completeConnection()` reads the
  return URI and submits the step `connection_return` with the one-time code and the PKCE
  verifier. After the error `connection_failed`, it reads the flow. `setCodeVerifier()`
  gives the verifier again after an app restart.
