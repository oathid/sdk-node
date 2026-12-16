import { useState } from 'react';
import { api } from '../api/client';
import type { ClientCreate, ClientWithSecret } from '../api/types';
import { Data, PageHeading, Properties, usePageTitle } from '../components/common';
import { FormError } from '../components/FormError';
import { CheckboxField, RadioGroup, TextAreaField, TextField } from '../components/fields';
import { useCreateForm } from '../components/useCreateForm';
import { authMethodLabel } from '../format';
import { RouteLink } from '../components/Permitted';
import { t } from '../i18n';

// The methods of the form, in the order of the form. The form does not show private_key_jwt, because that method must have a JWKS.
const AUTH_METHODS = ['client_secret_basic', 'client_secret_post', 'none'] as const;
type AuthMethod = (typeof AUTH_METHODS)[number];

// The key of the hint of each method: where the client sends its secret.
const METHOD_HINTS: Record<AuthMethod, string> = {
  client_secret_basic: 'clientNew.methodBasicHint',
  client_secret_post: 'clientNew.methodPostHint',
  none: 'clientNew.methodNoneHint',
};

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
      () => setCopied(t('clientNew.secretCopied')),
      () => setCopied(t('clientNew.secretNotCopied')),
    );
  }
  return (
    <div className="secret">
      <p>
        <strong>{t('clientNew.secretCopyNow')}</strong>
        {t('clientNew.secretOnce')}
      </p>
      <p className="secret-value">
        <code id="client-secret">{secret}</code>
      </p>
      <div className="form-actions">
        <button type="button" className="button button-secondary" onClick={copy}>
          {t('clientNew.secretCopy')}
        </button>
        <p role="status" className="status">
          {copied}
        </p>
      </div>
    </div>
  );
}

export function ClientNewPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('clientNew.title'));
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
        ...(v.name.trim() === '' ? { name: t('clientNew.error.nameMissing') } : {}),
        ...(badUri ? { redirect_uris: t('clientNew.error.uriInvalid', { uri: badUri }) } : {}),
        ...(badOrigin
          ? { allowed_origins: t('clientNew.error.originInvalid', { origin: badOrigin }) }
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
      <PageHeading>{t('clientNew.title')}</PageHeading>
      {created ? (
        <section aria-labelledby="created-heading" className="panel panel-success">
          <h2 id="created-heading" tabIndex={-1}>
            {t('clientNew.created')}
          </h2>
          <Properties
            items={[
              [t('col.clientId'), <code key="id">{created.id}</code>],
              [t('col.name'), <Data key="name">{created.name ?? '—'}</Data>],
              [t('col.type'), <Data key="type">{created.type ?? '—'}</Data>],
              [t('col.clientAuthentication'), authMethodLabel(created.token_endpoint_auth_method)],
            ]}
          />
          {typeof created.client_secret === 'string' && created.client_secret && (
            <SecretPanel secret={created.client_secret} />
          )}
          <div className="form-actions">
            <RouteLink className="button button-primary" to={{ name: 'client', tenantId, clientId: created.id }}>
              {t('clientNew.open')}
            </RouteLink>
            <button type="button" className="button button-secondary" onClick={form.reset}>
              {t('clientNew.another')}
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="client-form-heading">
          <h2 id="client-form-heading" className="visually-hidden">
            {t('clientNew.formHeading')}
          </h2>
          <TextField
            id="name"
            label={t('col.name')}
            value={form.values.name}
            onChange={form.set('name')}
            required
            error={form.errors.name}
            autoComplete="off"
          />
          <RadioGroup
            id="token_endpoint_auth_method"
            legend={t('col.clientAuthentication')}
            value={form.values.token_endpoint_auth_method}
            onChange={(value) => {
              const method = AUTH_METHODS.find((item) => item === value);
              if (method) form.set('token_endpoint_auth_method')(method);
            }}
            options={AUTH_METHODS.map((method) => ({ value: method, label: authMethodLabel(method), hint: t(METHOD_HINTS[method]) }))}
            hint={t('clientNew.methodHint')}
            error={form.errors.token_endpoint_auth_method}
          />
          <TextAreaField
            id="redirect_uris"
            label={t('col.redirectUris')}
            value={form.values.redirect_uris}
            onChange={form.set('redirect_uris')}
            hint={t('clientNew.redirectHint')}
            error={form.errors.redirect_uris}
          />
          <TextAreaField
            id="allowed_origins"
            label={t('col.allowedOrigins')}
            value={form.values.allowed_origins}
            onChange={form.set('allowed_origins')}
            hint={t('clientNew.originsHint')}
            error={form.errors.allowed_origins}
          />
          <CheckboxField
            id="first_party"
            label={t('clientNew.firstPartyLabel')}
            checked={form.values.first_party}
            onChange={form.set('first_party')}
            hint={t('clientNew.firstPartyHint')}
            error={form.errors.first_party}
          />
          <FormError error={form.apiError} unmatched={form.unmatched} />
          <div className="form-actions">
            <button type="submit" className="button button-primary" disabled={form.busy}>
              {form.busy ? t('clientNew.busy') : t('clientNew.submit')}
            </button>
            <RouteLink className="button button-secondary" to={{ name: 'clients', tenantId }}>
              {t('common.cancel')}
            </RouteLink>
          </div>
        </form>
      )}
    </>
  );
}
