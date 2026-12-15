- `@oathid/flow` has the types of part B of the Preview 3 contract. The generated types
  (`FlowApi`) have the steps `connection`, `connection_return`, `profile` and
  `link_connection`, the group `connection` of the step `settings` and the method
  `magic_link`. They also have the types of `POST /v1/links` (`LinkRequest`, `LinkPreview`
  and `LinkResult`), and the members `client_id` and `return_to` of `Problem`. The
  `redirect` node also occurs in native mode, and the text of `RedirectNode` tells this.
- The admin app accepts the flow method `magic_link` of the Preview 3 contract. The flow
  definition page shows its name if a flow definition has it.
