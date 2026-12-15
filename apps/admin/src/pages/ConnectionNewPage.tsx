import { connectionsApi } from '../api/connections';
import type { Connection } from '../api/types';
import { Data, PageHeading, Properties, usePageTitle } from '../components/common';
import { ConnectionFields } from '../components/ConnectionFields';
import { ConnectionUrls } from '../components/ConnectionUrls';
import { FormError } from '../components/FormError';
import { RouteLink } from '../components/Permitted';
import { useCreateForm } from '../components/useCreateForm';
import {
  connectionCreateRequest,
  connectionPointers,
  connectionProblemFields,
  EMPTY_CONNECTION_VALUES,
  validateConnection,
  visibleFields,
  type ConnectionValues,
} from '../connection-form';
import { t } from '../i18n';
import { routeHref } from '../router';

export function ConnectionNewPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('connectionNew.title'));
  // The fields and the pointers follow the type and the preset. An error of a field that the
  // form does not show goes to the list of the problem.
  const form = useCreateForm<ConnectionValues, Connection>({
    initial: EMPTY_CONNECTION_VALUES,
    fields: (values) => visibleFields(values, 'create'),
    validate: (values) => validateConnection(values, 'create'),
    pointers: (values) => connectionPointers(visibleFields(values, 'create')),
    problemFields: connectionProblemFields(),
    submit: (values, key) => connectionsApi.createConnection(tenantId, connectionCreateRequest(values), key),
  });
  const created = form.result;

  return (
    <>
      <PageHeading>{t('connectionNew.title')}</PageHeading>
      {created ? (
        <section aria-labelledby="created-heading" className="panel panel-success">
          <h2 id="created-heading" tabIndex={-1}>
            {t('connectionNew.created')}
          </h2>
          <Properties
            items={[
              [t('col.id'), <code key="id">{created.id}</code>],
              [t('col.name'), <Data key="name">{created.name || '—'}</Data>],
            ]}
          />
          <p>{t('connectionNew.nextStep')}</p>
          <ConnectionUrls connection={created} headingLevel={3} />
          <div className="form-actions">
            <RouteLink className="button button-primary" to={{ name: 'connection', tenantId, connectionId: created.id }}>
              {t('connectionNew.open')}
            </RouteLink>
            <button type="button" className="button button-secondary" onClick={form.reset}>
              {t('connectionNew.another')}
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={form.onSubmit} noValidate className="form form-wide" aria-labelledby="connection-form-heading">
          <h2 id="connection-form-heading" className="visually-hidden">
            {t('connectionNew.formHeading')}
          </h2>
          <p className="lead">{t('connectionNew.lead')}</p>
          <ConnectionFields values={form.values} set={form.set} errors={form.errors} mode="create" />
          <FormError error={form.apiError} unmatched={form.unmatched} />
          <div className="form-actions">
            <button type="submit" className="button button-primary" disabled={form.busy}>
              {form.busy ? t('connectionNew.busy') : t('connectionNew.submit')}
            </button>
            <a className="button button-secondary" href={routeHref({ name: 'connections', tenantId })}>
              {t('common.cancel')}
            </a>
          </div>
        </form>
      )}
    </>
  );
}
