import { api } from '../api/client';
import type { Identity } from '../api/types';
import { PageHeading, Properties, usePageTitle } from '../components/common';
import { FormError } from '../components/FormError';
import { TextField } from '../components/fields';
import { useCreateForm } from '../components/useCreateForm';
import { identityLabel } from '../format';
import { routeHref } from '../router';

const EMAIL = /^[^\s@]+@[^\s@]+$/;

export function IdentityNewPage({ tenantId }: { tenantId: string }) {
  usePageTitle('Create an identity');
  const form = useCreateForm<{ email: string }, Identity>({
    initial: { email: '' },
    fields: ['email'],
    validate: (v) =>
      v.email.trim() === ''
        ? { email: 'Type an email address.' }
        : !EMAIL.test(v.email.trim())
          ? { email: 'Type a valid email address, for example name@example.com.' }
          : {},
    pointers: { 'traits/email': 'email', traits: 'email' },
    // The API sends 409 identifier_taken when another identity has this email address.
    problemFields: { identifier_taken: { field: 'email', text: 'Another identity has this email address.' } },
    submit: (v, key) => api.createIdentity(tenantId, { traits: { email: v.email.trim() } }, key),
  });
  const created = form.result;

  return (
    <>
      <PageHeading>Create an identity</PageHeading>
      {created ? (
        <section aria-labelledby="created-heading" className="panel panel-success">
          <h2 id="created-heading" tabIndex={-1}>
            The identity is created.
          </h2>
          <Properties
            items={[
              ['ID', <code key="id">{created.id}</code>],
              ['Identifier', identityLabel(created)],
            ]}
          />
          <div className="form-actions">
            <a
              className="button button-primary"
              href={routeHref({ name: 'identity', tenantId, identityId: created.id })}
            >
              Open the identity
            </a>
            <button type="button" className="button button-secondary" onClick={form.reset}>
              Create another identity
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="identity-form-heading">
          <h2 id="identity-form-heading" className="visually-hidden">
            Identity details
          </h2>
          <TextField
            id="email"
            label="Email address"
            type="email"
            value={form.values.email}
            onChange={form.set('email')}
            required
            error={form.errors.email}
            autoComplete="off"
            spellCheck={false}
          />
          <FormError error={form.apiError} unmatched={form.unmatched} />
          <div className="form-actions">
            <button type="submit" className="button button-primary" disabled={form.busy}>
              {form.busy ? 'Creating identity' : 'Create identity'}
            </button>
            <a className="button button-secondary" href={routeHref({ name: 'identities', tenantId })}>
              Cancel
            </a>
          </div>
        </form>
      )}
    </>
  );
}
