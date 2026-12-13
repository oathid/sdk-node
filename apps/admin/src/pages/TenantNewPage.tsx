import { api } from '../api/client';
import type { Tenant } from '../api/types';
import { PageHeading, Properties, usePageTitle } from '../components/common';
import { FormError } from '../components/FormError';
import { TextField } from '../components/fields';
import { useCreateForm } from '../components/useCreateForm';
import { routeHref } from '../router';

const SLUG = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

export function TenantNewPage() {
  usePageTitle('Create a tenant');
  const form = useCreateForm<{ slug: string; name: string }, Tenant>({
    initial: { slug: '', name: '' },
    fields: ['slug', 'name'],
    validate: (v) => ({
      ...(v.slug.trim() === ''
        ? { slug: 'Type a slug.' }
        : !SLUG.test(v.slug.trim())
          ? { slug: 'Use only lowercase letters, digits and hyphens.' }
          : {}),
      ...(v.name.trim() === '' ? { name: 'Type a name.' } : {}),
    }),
    pointers: { slug: 'slug', name: 'name' },
    submit: (v, key) => api.createTenant({ slug: v.slug.trim(), name: v.name.trim() }, key),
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
            hint="Use lowercase letters, digits and hyphens."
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
