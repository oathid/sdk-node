- The admin app sets the access of an API key to all tenants with the value `["*"]` of the
  Admin API. For the roles `tenant_admin`, `support_agent` and `auditor`, "All tenants" sends
  `tenant_ids` = `["*"]`, and "Selected tenants only" sends one or more tenant IDs. An owner key
  sends no tenants, because its role gives it all tenants. The form shows the errors `required`
  and `not_permitted` of the server on `tenant_ids`. The list of the keys and the new key show
  "All tenants" for `["*"]` and for an owner key, never the value `*`. They show "No tenants"
  for an empty list. A key with `["*"]` opens all tenants in the admin app. A key that is not an
  owner key and has an empty list gets no tenant. For the keys that are not owner keys, the
  admin app must have the server release 0.33.1 or a subsequent release.
