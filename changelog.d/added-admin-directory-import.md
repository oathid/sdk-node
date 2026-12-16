- The admin app starts an identity import from the directory module of a tenant (LDAP or
  Active Directory), after a confirmation that tells the effect. The job page shows the job
  as for an NDJSON file. The page shows the next action for a `409` and a `503` response.
- The new page "Password migration hook" sets the hook `migrate_credential` of a tenant: an
  HTTPS endpoint with a signing secret, or the directory module. Each save sends `If-Match`,
  and a `412` response shows the reload action. Only the roles with `updateTenant` see the form.
