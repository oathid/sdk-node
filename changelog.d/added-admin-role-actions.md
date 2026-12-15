- The admin app shows only the actions that the role of the API key can do: links,
  buttons, forms and navigation items. The roles of each operation come from
  `x-oathid-roles` of the Admin API contract. The header shows the name and the role
  of the key. The Admin API continues to examine the role of each request.
- A role that can read an item, but cannot change it, sees the values of the item.
  The page does not show the edit form. An example is an auditor on the risk policy.
- The sign-in of the admin app reads `GET /admin/v1/me`. Thus a key with the role
  `support_agent` can sign in. A role that cannot list the tenants selects a tenant
  from the assigned tenants of the key, or types the ID of a tenant.
