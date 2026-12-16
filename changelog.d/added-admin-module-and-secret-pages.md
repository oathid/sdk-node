- The admin app has a modules page for each tenant. The page shows the module of each slot
  of the interface catalog. It makes a form for the configuration of the module from its
  JSON Schema. A field for a secret is a select of the names of the tenant secrets. The save
  is a JSON Merge Patch of the tenant with `If-Match`.
- The admin app has a secrets page for each tenant. The page lists the names and the times
  of the secrets, sets a value, and deletes a secret after a confirmation. A value field
  writes only, and the page never shows a value.
- The flow definitions page offers the methods `password`, `sms_code` and `magic_link` for
  the `sign_in` and `registration` flows, and the member `profile_step`.
- The tenant page and the flow definitions pages show the warnings of the tenant, for example
  a password method without a list of breached passwords.
