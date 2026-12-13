import { useState } from 'react';
import { api } from '../api/client';
import type { ClientCreated, ClientType } from '../api/types';
import { PageHeading, Properties, usePageTitle } from '../components/common';
import { FormError } from '../components/FormError';
import { CheckboxField, SelectField, TextAreaField, TextField } from '../components/fields';
import { useCreateForm } from '../components/useCreateForm';
import { routeHref } from '../router';

interface Values {
  name: string;
  type: ClientType;
  redirect_uris: string;
  first_party: boolean;
}

function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function invalidUri(value: string): boolean {
  try {
    new URL(value);
    return false;
  } catch {
    return true;
  }
}

function SecretPanel({ secret }: { secret: string }) {
  const [copied, setCopied] = useState<string>('');
  function copy(): void {
    navigator.clipboard.writeText(secret).then(
      () => setCopied('The secret is copied.'),
      () => setCopied('The browser did not copy the secret. Select the text and copy it.'),
    );
  }
  return (
    <div className="secret">
      <p>
        <strong>Copy the client secret now.</strong> You cannot see it again.
      </p>
      <p className="secret-value">
        <code id="client-secret">{secret}</code>
      </p>
      <div className="form-actions">
        <button type="button" className="button button-secondary" onClick={copy}>
          Copy secret
        </button>
        <p role="status" className="status">
          {copied}
        </p>
      </div>
    </div>
  );
}

export function ClientNewPage({ tenantId }: { tenantId: string }) {
  usePageTitle('Create a client');
  const form = useCreateForm<Values, ClientCreated>({
    initial: { name: '', type: 'confidential', redirect_uris: '', first_party: false },
    fields: ['name', 'type', 'redirect_uris', 'first_party'],
    validate: (v) => {
      const bad = splitLines(v.redirect_uris).find(invalidUri);
      return {
        ...(v.name.trim() === '' ? { name: 'Type a name.' } : {}),
        ...(splitLines(v.redirect_uris).length === 0
          ? { redirect_uris: 'Type one or more redirect URIs.' }
          : bad
            ? { redirect_uris: `This URI is not valid: ${bad}` }
            : {}),
      };
    },
    pointers: { name: 'name', type: 'type', redirect_uris: 'redirect_uris', first_party: 'first_party' },
    submit: (v, key) =>
      api.createClient(
        tenantId,
        { name: v.name.trim(), type: v.type, redirect_uris: splitLines(v.redirect_uris), first_party: v.first_party },
        key,
      ),
  });
  const created = form.result;

  return (
    <>
      <PageHeading>Create a client</PageHeading>
      {created ? (
        <section aria-labelledby="created-heading" className="panel panel-success">
          <h2 id="created-heading" tabIndex={-1}>
            The client is created.
          </h2>
          <Properties
            items={[
              ['Client ID', <code key="id">{created.id}</code>],
              ['Name', created.name ?? '—'],
              ['Type', created.type ?? '—'],
            ]}
          />
          {typeof created.client_secret === 'string' && created.client_secret && (
            <SecretPanel secret={created.client_secret} />
          )}
          <div className="form-actions">
            <a className="button button-primary" href={routeHref({ name: 'client', tenantId, clientId: created.id })}>
              Open the client
            </a>
            <button type="button" className="button button-secondary" onClick={form.reset}>
              Create another client
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="client-form-heading">
          <h2 id="client-form-heading" className="visually-hidden">
            Client details
          </h2>
          <TextField
            id="name"
            label="Name"
            value={form.values.name}
            onChange={form.set('name')}
            required
            error={form.errors.name}
            autoComplete="off"
          />
          <SelectField
            id="type"
            label="Type"
            value={form.values.type}
            onChange={(value) => form.set('type')(value === 'public' ? 'public' : 'confidential')}
            options={[
              { value: 'confidential', label: 'Confidential (server application with a secret)' },
              { value: 'public', label: 'Public (browser or mobile application, no secret)' },
            ]}
            required
            error={form.errors.type}
          />
          <TextAreaField
            id="redirect_uris"
            label="Redirect URIs"
            value={form.values.redirect_uris}
            onChange={form.set('redirect_uris')}
            required
            hint="Type one URI on each line."
            error={form.errors.redirect_uris}
          />
          <CheckboxField
            id="first_party"
            label="First-party client"
            checked={form.values.first_party}
            onChange={form.set('first_party')}
            hint="Select this if your organization owns the application."
            error={form.errors.first_party}
          />
          <FormError error={form.apiError} unmatched={form.unmatched} />
          <div className="form-actions">
            <button type="submit" className="button button-primary" disabled={form.busy}>
              {form.busy ? 'Creating client' : 'Create client'}
            </button>
            <a className="button button-secondary" href={routeHref({ name: 'clients', tenantId })}>
              Cancel
            </a>
          </div>
        </form>
      )}
    </>
  );
}
