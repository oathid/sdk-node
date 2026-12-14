- The account app has the route `/logout` and the component `<oathid-logout>`. The end
  session endpoint sends the browser to this screen if the request has no `id_token_hint`.
  The screen shows the name of the app if the server gives it. "Sign out" ends the
  session, and "Cancel" keeps it. The screen does not start a `logout` flow. Without a
  flow ID, it shows a message with a next action. The text of a result comes from the key
  `status.complete.<flow type>.<result type>`. If that key has no text, the text comes
  from `status.complete.<result type>`.
