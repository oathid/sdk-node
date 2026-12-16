- The admin app lists the tenants of the API key for the role `support_agent`, as for the
  other roles. For that role, the list shows the name, the issuer and the ID of each tenant.
  The name links to the identities of the tenant. The start page with the links to the
  assigned tenants and the form for a tenant ID is removed. A tenant that the API key cannot
  use shows the page "Page not found", because the Admin API gives `404 not_found` for it.
  For the role `support_agent`, the admin app must have the server release 0.32.0 or a
  subsequent release.
