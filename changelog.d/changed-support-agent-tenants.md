- The admin app lists the tenants of the API key for the role `support_agent`, as for the
  other roles. That role gets a summary of each tenant: the ID, the slug, the name, the issuer
  and the UI URL. The overview of a tenant shows only these fields for that role, with no
  action to change or delete the tenant. The pages of the modules and of the password
  migration use all the data of a tenant, thus that role cannot open them. The start page
  with the links to the assigned tenants and the form for a tenant ID is removed. A tenant
  that the API key cannot use shows the page "Page not found", because the Admin API gives
  `404 not_found` for it. For the role `support_agent`, the admin app must have the server
  release 0.32.1 or a subsequent release.
