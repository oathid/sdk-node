import { api } from '../api/client';
import type { Identity } from '../api/types';
import { Data, PageHeading, Properties, usePageTitle } from '../components/common';
import { FormError } from '../components/FormError';
import { TextField } from '../components/fields';
import { useCreateForm } from '../components/useCreateForm';
import { identityLabel } from '../format';
import { t } from '../i18n';
import { routeHref } from '../router';

const EMAIL = /^[^\s@]+@[^\s@]+$/;

export function IdentityNewPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('identityNew.title'));
  const form = useCreateForm<{ email: string }, Identity>({
    initial: { email: '' },
    fields: ['email'],
    validate: (v) =>
      v.email.trim() === ''
        ? { email: t('identityNew.error.emailMissing') }
        : !EMAIL.test(v.email.trim())
          ? { email: t('identityNew.error.emailInvalid') }
          : {},
    pointers: { 'traits/email': 'email', traits: 'email' },
    // The API sends 409 identifier_taken when another identity has this email address.
    problemFields: { identifier_taken: { field: 'email', text: t('identityNew.error.emailTaken') } },
    submit: (v, key) => api.createIdentity(tenantId, { traits: { email: v.email.trim() } }, key),
  });
  const created = form.result;

  return (
    <>
      <PageHeading>{t('identityNew.title')}</PageHeading>
      {created ? (
        <section aria-labelledby="created-heading" className="panel panel-success">
          <h2 id="created-heading" tabIndex={-1}>
            {t('identityNew.created')}
          </h2>
          <Properties
            items={[
              [t('col.id'), <code key="id">{created.id}</code>],
              [t('col.identifier'), <Data key="identifier">{identityLabel(created)}</Data>],
            ]}
          />
          <div className="form-actions">
            <a
              className="button button-primary"
              href={routeHref({ name: 'identity', tenantId, identityId: created.id })}
            >
              {t('identityNew.open')}
            </a>
            <button type="button" className="button button-secondary" onClick={form.reset}>
              {t('identityNew.another')}
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="identity-form-heading">
          <h2 id="identity-form-heading" className="visually-hidden">
            {t('identityNew.formHeading')}
          </h2>
          <TextField
            id="email"
            label={t('identityNew.emailLabel')}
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
              {form.busy ? t('identityNew.busy') : t('identityNew.submit')}
            </button>
            <a className="button button-secondary" href={routeHref({ name: 'identities', tenantId })}>
              {t('common.cancel')}
            </a>
          </div>
        </form>
      )}
    </>
  );
}
