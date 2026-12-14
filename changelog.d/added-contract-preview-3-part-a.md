- `@oathid/flow` has the types of part A of the Preview 3 contract. An input node can have
  a `hint`, for example the length of a new password. The generated types (`FlowApi`) have
  the steps `password` and `password_create`, the `redirect` node and the hint.
- The admin app accepts the flow methods `password` and `sms_code` of the Preview 3
  contract. The flow definition page shows their names if a flow definition has them.
