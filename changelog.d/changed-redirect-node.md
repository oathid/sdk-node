- `@oathid/elements` shows the `redirect` node of the Preview 3 contract. The link text is
  the label `button.connection` ("Continue with {name}") with the name of the connection.
  The key `button.connection` replaces the key `button.redirect` of release 0.3.0. Move a
  translation or a theme override of `button.redirect` to `button.connection`, and use the
  placeholder `{name}`.
- The link of a `redirect` node opens its URL in the same window. It has the attributes
  `data-provider` and `data-connection`, for the icon of a theme. The renderer shows no
  brand logos. A node without a label gets the name of a provider preset, else the new
  text `button.connection_default` ("Continue with single sign-on").
- The renderer accepts an `http` URL on `[::1]` for development, in addition to
  `localhost` and `127.0.0.1`. This rule applies to the `redirect` and `image` nodes and
  to the legal links of a theme.
