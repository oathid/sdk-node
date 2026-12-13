import { api } from '../api/client';
import type { Tenant, TenantCreate } from '../api/types';
import { PageHeading, Properties, usePageTitle } from '../components/common';
import { FormError } from '../components/FormError';
import { TextField } from '../components/fields';
import { useCreateForm } from '../components/useCreateForm';
import { routeHref } from '../router';

// The pattern of TenantCreate.slug in the Admin API document.
const SLUG = /^[a-z0-9][a-z0-9-]{1,62}$/;
const HOST = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

interface Values {
  slug: string;
  name: string;
  domain: string;
  issuer: string;
  ui_url: string;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function validate(v: Values): Partial<Record<keyof Values, string>> {
  const errors: Partial<Record<keyof Values, string>> = {};
  const slug = v.slug.trim();
  const domain = v.domain.trim();
  const issuer = v.issuer.trim();
  const uiUrl = v.ui_url.trim();
  if (!slug) errors.slug = 'Type a slug.';
  else if (!SLUG.test(slug)) errors.slug = 'Use 2 to 63 lowercase letters, digits and hyphens. Start with a letter or a digit.';
  if (!v.name.trim()) errors.name = 'Type a name.';
  if (domain && !HOST.test(domain)) errors.domain = 'Type a host and an optional port, for example id.example.com.';
  if (issuer && !isHttpUrl(issuer)) errors.issuer = 'Type a full URL, for example https://id.example.com.';
  else if (!issuer && !domain) errors.issuer = 'Type an issuer URL, or type a domain.';
  if (uiUrl && !isHttpUrl(uiUrl)) errors.ui_url = 'Type a full URL, for example https://id.example.com.';
  return errors;
}

// Send the optional fields only when they have a value.
function toRequest(v: Values): TenantCreate {
  const body: TenantCreate = { slug: v.slug.trim(), name: v.name.trim() };
  if (v.domain.trim()) body.domain = v.domain.trim();
  if (v.issuer.trim()) body.issuer = v.issuer.trim();
  if (v.ui_url.trim()) body.ui_url = v.ui_url.trim();
  return body;
}

export function TenantNewPage() {
  usePageTitle('Create a tenant');
  const form = useCreateForm<Values, Tenant>({
    initial: { slug: '', name: '', domain: '', issuer: '', ui_url: '' },
    fields: ['slug', 'name', 'domain', 'issuer', 'ui_url'],
    validate,
    pointers: { slug: 'slug', name: 'name', domain: 'domain', issuer: 'issuer', ui_url: 'ui_url' },
    submit: (v, key) => api.createTenant(toRequest(v), key),
  });

  return (
    <>
      <PageHeading>Create a tenant</PageHeading>
      {form.result ? (
        <section aria-labelledby="created-heading" className="panel panel-success">
          <h2 id="created-heading" tabIndex={-1}>
            The tenant is created.
          </h2>
          <Properties
            items={[
              ['ID', <code key="id">{form.result.id}</code>],
              ['Name', form.result.name ?? '—'],
              ['Issuer', <span key="issuer" className="break">{form.result.issuer ?? '—'}</span>],
            ]}
          />
          <div className="form-actions">
            <a className="button button-primary" href={routeHref({ name: 'tenant', tenantId: form.result.id })}>
              Open the tenant
            </a>
            <button type="button" className="button button-secondary" onClick={form.reset}>
              Create another tenant
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="tenant-form-heading">
          <h2 id="tenant-form-heading" className="visually-hidden">
            Tenant details
          </h2>
          <TextField
            id="slug"
            label="Slug"
            value={form.values.slug}
            onChange={form.set('slug')}
            required
            hint="Use 2 to 63 lowercase letters, digits and hyphens."
            error={form.errors.slug}
            autoComplete="off"
            spellCheck={false}
          />
          <TextField
            id="name"
            label="Name"
            value={form.values.name}
            onChange={form.set('name')}
            required
            error={form.errors.name}
            autoComplete="off"
          />
          <TextField
            id="domain"
            label="Domain"
            value={form.values.domain}
            onChange={form.set('domain')}
            hint="The host and an optional port. If you type a domain and no issuer, the issuer is https://{domain}."
            error={form.errors.domain}
            autoComplete="off"
            spellCheck={false}
          />
          <TextField
            id="issuer"
            label="Issuer URL"
            value={form.values.issuer}
            onChange={form.set('issuer')}
            hint="Type an issuer if you do not type a domain. Without a domain, the issuer must end with /t/{slug}."
            error={form.errors.issuer}
            autoComplete="off"
            spellCheck={false}
          />
          <TextField
            id="ui_url"
            label="UI URL"
            value={form.values.ui_url}
            onChange={form.set('ui_url')}
            hint="The URL of the user-facing UI. If you do not type it, the API uses the issuer URL."
            error={form.errors.ui_url}
            autoComplete="off"
            spellCheck={false}
          />
          <FormError error={form.apiError} unmatched={form.unmatched} />
          <div className="form-actions">
            <button type="submit" className="button button-primary" disabled={form.busy}>
              {form.busy ? 'Creating tenant' : 'Create tenant'}
            </button>
            <a className="button button-secondary" href={routeHref({ name: 'tenants' })}>
              Cancel
            </a>
          </div>
        </form>
      )}
    </>
  );
}
