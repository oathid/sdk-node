- `FlowClient` has `previewLink` and `useLink` for the magic links of Preview 3
  (`POST /v1/links`). The problem `flow_expired` of a link has the `client_id` and the
  `return_to` of its flow.
- The account app has the page of a magic link, `/link#token=...`. The page reads the
  token from the fragment and removes it from the address bar. It shows the masked
  address of the server and one button that continues the sign-in on this device. A link
  that is not valid opens the sign-in page with a message and a button that starts a new
  sign-in.
- The identifier step shows the button of the magic link, and the code step shows that
  the email has a link and a code.
- The access log of the image `account-ui` has no token of a magic link and no `Location`
  header.
