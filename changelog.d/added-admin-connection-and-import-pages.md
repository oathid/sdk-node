- The admin app has pages for the connections of a tenant: social sign-in, OpenID Connect
  and SAML 2.0. A person lists, adds, reads, updates and deletes a connection. The page
  never shows a client secret or a private key after the save. It shows the callback URL
  with a copy button.
- A connection form sets the email domains of the connection and the button on the sign-in
  screen. A domain of a different connection shows its error on the domains field.
- The admin app has pages for the identity imports of a tenant. A person uploads an NDJSON
  file and sees the state, the counts and the lines with an error of each job. The page
  reads the job again until the job is completed.
