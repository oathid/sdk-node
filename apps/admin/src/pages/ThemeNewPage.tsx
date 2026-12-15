import { api } from '../api/client';
import type { Theme } from '../api/types';
import { Data, PageHeading, Properties, usePageTitle } from '../components/common';
import { FormError } from '../components/FormError';
import { ThemeFields } from '../components/ThemeFields';
import { useCreateForm } from '../components/useCreateForm';
import { RouteLink } from '../components/Permitted';
import { t } from '../i18n';
import { EMPTY_THEME_VALUES, THEME_FIELDS, THEME_POINTERS, themeCreateRequest, validateTheme, type ThemeValues } from '../theme-form';

export function ThemeNewPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('themeNew.title'));
  const form = useCreateForm<ThemeValues, Theme>({
    initial: EMPTY_THEME_VALUES,
    fields: THEME_FIELDS,
    validate: validateTheme,
    pointers: THEME_POINTERS,
    submit: (values, key) => api.createTheme(tenantId, themeCreateRequest(values), key),
  });
  const created = form.result;

  return (
    <>
      <PageHeading>{t('themeNew.title')}</PageHeading>
      {created ? (
        <section aria-labelledby="created-heading" className="panel panel-success">
          <h2 id="created-heading" tabIndex={-1}>
            {t('themeNew.created')}
          </h2>
          <Properties
            items={[
              [t('col.id'), <code key="id">{created.id}</code>],
              [t('col.name'), <Data key="name">{created.name || '—'}</Data>],
              [t('col.appliesTo'), created.client_id ? <Data key="client">{created.client_id}</Data> : t('themes.tenantDefault')],
            ]}
          />
          <div className="form-actions">
            <RouteLink className="button button-primary" to={{ name: 'theme', tenantId, themeId: created.id }}>
              {t('themeNew.open')}
            </RouteLink>
            <button type="button" className="button button-secondary" onClick={form.reset}>
              {t('themeNew.another')}
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={form.onSubmit} noValidate className="form form-wide" aria-labelledby="theme-form-heading">
          <h2 id="theme-form-heading" className="visually-hidden">
            {t('themeNew.formHeading')}
          </h2>
          <p className="lead">{t('themeNew.lead')}</p>
          <ThemeFields values={form.values} set={form.set} errors={form.errors} />
          <FormError error={form.apiError} unmatched={form.unmatched} />
          <div className="form-actions">
            <button type="submit" className="button button-primary" disabled={form.busy}>
              {form.busy ? t('themeNew.busy') : t('themeNew.submit')}
            </button>
            <RouteLink className="button button-secondary" to={{ name: 'themes', tenantId }}>
              {t('common.cancel')}
            </RouteLink>
          </div>
        </form>
      )}
    </>
  );
}
