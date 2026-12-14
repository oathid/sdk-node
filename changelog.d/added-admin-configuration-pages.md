- The admin app has pages for the themes, the risk policy, the flow definitions and the
  webhooks of a tenant. The theme page edits the light colors, the dark colors, the other
  tokens, the logo, the languages and the text overrides, and shows a preview. If the
  Admin API refuses a theme with too little contrast, the page shows each color pair with
  its contrast ratio. The webhook page sends a test event.
- Each update in the admin app sends the `ETag` of the item in `If-Match`. If a different
  person changed the item, the page keeps the input of the form and shows a reload action.
