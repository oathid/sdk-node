/**
 * A host with an optional port, for example `id.example.com`, `bücher.example:8443` or
 * `127.0.0.1`. The check refuses a scheme, a path, a space and other characters that a
 * host cannot have. It accepts the letters of each script, because the server accepts an
 * internationalized domain: it converts the domain to its ASCII form and examines it
 * (admin.yaml, TenantCreate.domain). The server stays the authority for the host rules.
 */
const HOST = /^[\p{L}\p{M}\p{N}.-]+(?::\d{1,5})?$/u;

/** Tell if a value can be the domain of a tenant: a host and an optional port. */
export function isHost(value: string): boolean {
  return HOST.test(value);
}
