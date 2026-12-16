- The page of a magic link keeps the client and the return URL of the preview. After the
  read of the token, the address bar has them in the query, but never the token. After a
  reload of the page, or after a link that is not valid, "Sign in" starts a new sign-in for
  that client. `<oathid-link>` has the attributes `client-id` and `return-to` for them.
