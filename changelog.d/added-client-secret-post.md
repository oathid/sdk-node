- The admin app makes OAuth clients with the authentication method `client_secret_post`.
  The form of a new client shows a hint for each method. The hint tells where the client
  sends its secret: in the HTTP Basic header or in the form body. After the create, the page
  shows the client secret one time for the two methods. The client list and the client page
  show a label for the method. For this method, the admin app must have the server release
  0.33.0 or a subsequent release.
- On a narrow screen, each list of values in the admin app shows each name above its value.
  The client list scrolls in its own region. Thus the page does not get wider than the screen.
