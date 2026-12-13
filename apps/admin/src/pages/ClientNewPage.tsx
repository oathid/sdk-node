import { useState } from 'react';
import { api } from '../api/client';
import type { ClientCreate, ClientWithSecret } from '../api/types';
import { PageHeading, Properties, usePageTitle } from '../components/common';
import { FormError } from '../components/FormError';
import { CheckboxField, SelectField, TextAreaField, TextField } from '../components/fields';
import { useCreateForm } from '../components/useCreateForm';
import { authMethodLabel } from '../format';
import { routeHref } from '../router';

// The form offers two methods. private_key_jwt needs a JWKS, so the form leaves it out.
type AuthMethod = 'none' | 'client_secret_basic';

interface Values {
  name: string;
  token_endpoint_auth_method: AuthMethod;
  redirect_uris: string;
  allowed_origins: string;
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

// An origin is a scheme, a host and an optional port, with no path.
function invalidOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return url.origin === 'null' || url.origin !== value.replace(/\/$/, '');
  } catch {
    return true;
  }
}

function toRequest(v: Values): ClientCreate {
  const body: ClientCreate = {
    name: v.name.trim(),
    token_endpoint_auth_method: v.token_endpoint_auth_method,
    redirect_uris: splitLines(v.redirect_uris),
    first_party: v.first_party,
  };
  const origins = splitLines(v.allowed_origins);
  if (origins.length) body.allowed_origins = origins;
  return body;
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
  const form = useCreateForm<Values, ClientWithSecret>({
    initial: {
      name: '',
      token_endpoint_auth_method: 'client_secret_basic',
      redirect_uris: '',
      allowed_origins: '',
      first_party: false,
    },
    fields: ['name', 'token_endpoint_auth_method', 'redirect_uris', 'allowed_origins', 'first_party'],
    validate: (v) => {
      const badUri = splitLines(v.redirect_uris).find(invalidUri);
      const badOrigin = splitLines(v.allowed_origins).find(invalidOrigin);
      return {
        ...(v.name.trim() === '' ? { name: 'Type a name.' } : {}),
        ...(badUri ? { redirect_uris: `This URI is not valid: ${badUri}` } : {}),
        ...(badOrigin
          ? { allowed_origins: `This origin is not valid: ${badOrigin}. Type a scheme, a host and an optional port only.` }
          : {}),
      };
    },
    pointers: {
      name: 'name',
      token_endpoint_auth_method: 'token_endpoint_auth_method',
      redirect_uris: 'redirect_uris',
      allowed_origins: 'allowed_origins',
      first_party: 'first_party',
    },
    submit: (v, key) => api.createClient(tenantId, toRequest(v), key),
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
              ['Client authentication', authMethodLabel(created.token_endpoint_auth_method)],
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
            id="token_endpoint_auth_method"
            label="Client authentication"
            value={form.values.token_endpoint_auth_method}
            onChange={(value) => form.set('token_endpoint_auth_method')(value === 'none' ? 'none' : 'client_secret_basic')}
            options={[
              { value: 'client_secret_basic', label: 'Client secret: confidential client' },
              { value: 'none', label: 'None: public client with PKCE' },
            ]}
            required
            hint="With a client secret, the API shows the secret one time after you create the client."
            error={form.errors.token_endpoint_auth_method}
          />
          <TextAreaField
            id="redirect_uris"
            label="Redirect URIs"
            value={form.values.redirect_uris}
            onChange={form.set('redirect_uris')}
            hint="Type one URI on each line."
            error={form.errors.redirect_uris}
          />
          <TextAreaField
            id="allowed_origins"
            label="Allowed origins"
            value={form.values.allowed_origins}
            onChange={form.set('allowed_origins')}
            hint="Type one origin on each line, for example https://app.example.com. The origins control CORS and the return_to of browser flows."
            error={form.errors.allowed_origins}
          />
          <CheckboxField
            id="first_party"
            label="First-party client"
            checked={form.values.first_party}
            onChange={form.set('first_party')}
            hint="Only a first-party client can start native flows and skip the consent screen."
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
