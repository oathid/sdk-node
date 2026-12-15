import { api } from '../api/client';
import type { Tenant, TenantCreate } from '../api/types';
import { Data, PageHeading, Properties, usePageTitle } from '../components/common';
import { FormError } from '../components/FormError';
import { TextField } from '../components/fields';
import { useCreateForm } from '../components/useCreateForm';
import { RouteLink } from '../components/Permitted';
import { t } from '../i18n';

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
  if (!slug) errors.slug = t('tenantNew.error.slugMissing');
  else if (!SLUG.test(slug)) errors.slug = t('tenantNew.error.slugInvalid');
  if (!v.name.trim()) errors.name = t('tenantNew.error.nameMissing');
  if (domain && !HOST.test(domain)) errors.domain = t('tenantNew.error.domainInvalid');
  if (issuer && !isHttpUrl(issuer)) errors.issuer = t('tenantNew.error.urlInvalid');
  else if (!issuer && !domain) errors.issuer = t('tenantNew.error.issuerMissing');
  if (uiUrl && !isHttpUrl(uiUrl)) errors.ui_url = t('tenantNew.error.urlInvalid');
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
  usePageTitle(t('tenantNew.title'));
  const form = useCreateForm<Values, Tenant>({
    initial: { slug: '', name: '', domain: '', issuer: '', ui_url: '' },
    fields: ['slug', 'name', 'domain', 'issuer', 'ui_url'],
    validate,
    pointers: { slug: 'slug', name: 'name', domain: 'domain', issuer: 'issuer', ui_url: 'ui_url' },
    submit: (v, key) => api.createTenant(toRequest(v), key),
  });

  return (
    <>
      <PageHeading>{t('tenantNew.title')}</PageHeading>
      {form.result ? (
        <section aria-labelledby="created-heading" className="panel panel-success">
          <h2 id="created-heading" tabIndex={-1}>
            {t('tenantNew.created')}
          </h2>
          <Properties
            items={[
              [t('col.id'), <code key="id">{form.result.id}</code>],
              [t('col.name'), <Data key="name">{form.result.name ?? '—'}</Data>],
              [t('col.issuer'), <Data key="issuer" className="break">{form.result.issuer ?? '—'}</Data>],
            ]}
          />
          <div className="form-actions">
            <RouteLink className="button button-primary" to={{ name: 'tenant', tenantId: form.result.id }}>
              {t('tenantNew.open')}
            </RouteLink>
            <button type="button" className="button button-secondary" onClick={form.reset}>
              {t('tenantNew.another')}
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="tenant-form-heading">
          <h2 id="tenant-form-heading" className="visually-hidden">
            {t('tenantNew.formHeading')}
          </h2>
          <TextField
            id="slug"
            label={t('col.slug')}
            value={form.values.slug}
            onChange={form.set('slug')}
            required
            hint={t('tenantNew.slugHint')}
            error={form.errors.slug}
            autoComplete="off"
            spellCheck={false}
          />
          <TextField
            id="name"
            label={t('col.name')}
            value={form.values.name}
            onChange={form.set('name')}
            required
            error={form.errors.name}
            autoComplete="off"
          />
          <TextField
            id="domain"
            label={t('col.domain')}
            value={form.values.domain}
            onChange={form.set('domain')}
            hint={t('tenantNew.domainHint')}
            error={form.errors.domain}
            autoComplete="off"
            spellCheck={false}
          />
          <TextField
            id="issuer"
            label={t('tenantNew.issuerLabel')}
            value={form.values.issuer}
            onChange={form.set('issuer')}
            hint={t('tenantNew.issuerHint')}
            error={form.errors.issuer}
            autoComplete="off"
            spellCheck={false}
          />
          <TextField
            id="ui_url"
            label={t('col.uiUrl')}
            value={form.values.ui_url}
            onChange={form.set('ui_url')}
            hint={t('tenantNew.uiUrlHint')}
            error={form.errors.ui_url}
            autoComplete="off"
            spellCheck={false}
          />
          <FormError error={form.apiError} unmatched={form.unmatched} />
          <div className="form-actions">
            <button type="submit" className="button button-primary" disabled={form.busy}>
              {form.busy ? t('tenantNew.busy') : t('tenantNew.submit')}
            </button>
            <RouteLink className="button button-secondary" to={{ name: 'tenants' }}>
              {t('common.cancel')}
            </RouteLink>
          </div>
        </form>
      )}
    </>
  );
}
