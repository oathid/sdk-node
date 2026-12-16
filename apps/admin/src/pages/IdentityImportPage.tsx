import { connectionsApi } from '../api/connections';
import type { IdentityImport, IdentityImportError } from '../api/types';
import { Data, ErrorAlert, Loading, OtherFields, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { DataTable, type Column } from '../components/DataTable';
import { Permitted, RouteLink } from '../components/Permitted';
import { formatNumber, unknownFields } from '../format';
import { importStateLabel, isActiveState, POLL_INTERVAL_MS, usePolledImport } from '../identity-imports';
import { t } from '../i18n';

const KNOWN = ['id', 'state', 'total', 'passed', 'failed', 'skipped', 'errors', 'errors_truncated', 'created_at', 'completed_at'] as const;

const count = (value: unknown) => (typeof value === 'number' ? formatNumber(value) : '—');

/** The description of an error code in the UI locale, or nothing for a code that the app does not know. */
function errorCodeText(code: string): string | null {
  const key = `importError.${code}`;
  const text = t(key);
  return text === key ? null : text;
}

/** The lines with an error. The server sends no value from the file: only the line, the code and the field. */
function ImportErrors({ job }: { job: IdentityImport }) {
  const errors = Array.isArray(job.errors) ? job.errors : [];
  const columns: Column<IdentityImportError>[] = [
    { header: t('col.line'), cell: (error) => count(error.line) },
    {
      header: t('col.code'),
      cell: (error) => {
        const text = errorCodeText(error.code);
        return (
          <>
            {text && <>{text} </>}
            <code translate="no">{error.code}</code>
          </>
        );
      },
    },
    { header: t('col.field'), cell: (error) => (error.field ? <code translate="no">{error.field}</code> : '—') },
  ];
  return (
    <section aria-labelledby="import-errors-heading">
      <h2 id="import-errors-heading">{t('importJob.errorsHeading')}</h2>
      <p className="hint">{t('importJob.errorsNote')}</p>
      {job.errors_truncated === true && (
        <p className="notice" id="import-errors-truncated">
          {t('importJob.errorsTruncated', { count: formatNumber(errors.length) })}
        </p>
      )}
      {errors.length > 0 ? (
        <DataTable
          caption={t('importJob.errorsCaption')}
          columns={columns}
          items={errors}
          rowKey={(error, index) => `${index}-${error.line}-${error.code}`}
          scrollable
        />
      ) : (
        <p className="empty">{t('importJob.errorsEmpty')}</p>
      )}
    </section>
  );
}

/**
 * The page of an identity import job. It reads the job again while its state is `queued` or
 * `running`, and announces each change of the state in the status region.
 */
export function IdentityImportPage({ tenantId, importId }: { tenantId: string; importId: string }) {
  const job = usePolledImport((signal) => connectionsApi.getIdentityImport(tenantId, importId, signal), [tenantId, importId]);
  usePageTitle(t('importJob.pageTitle', { id: importId }));
  const { state } = job;
  const data = state.status === 'ok' ? state.data : null;

  return (
    <>
      <PageHeading>
        {t('importJob.title')} <Data>{importId}</Data>
      </PageHeading>
      {/* The status region is on the page before the first change, thus a screen reader announces each change. */}
      <p role="status" className="job-state">
        {job.announcement}
      </p>
      {state.status === 'loading' && <Loading>{t('importJob.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('importJob.error')} />}
      {data && (
        <>
          <Properties
            items={[
              [t('col.id'), <code key="id">{data.id}</code>],
              [t('col.state'), <strong key="state">{importStateLabel(data.state)}</strong>],
              [t('col.lines'), count(data.total)],
              [t('col.passed'), count(data.passed)],
              [t('col.failed'), count(data.failed)],
              [t('col.skipped'), count(data.skipped)],
              [t('col.created'), <Time key="created" value={data.created_at} />],
              [t('col.completed'), <Time key="completed" value={data.completed_at} />],
            ]}
          />
          {isActiveState(data.state) && !job.pollError && (
            <p className="notice">{t('importJob.polling', { seconds: formatNumber(POLL_INTERVAL_MS / 1000) })}</p>
          )}
          {job.pollError && (
            <div className="poll-error">
              <ErrorAlert error={job.pollError} heading={t('importJob.pollError')} />
              <button type="button" className="button button-secondary" onClick={job.retry}>
                {t('importJob.retry')}
              </button>
            </div>
          )}
          <ImportErrors job={data} />
          <OtherFields fields={unknownFields(data, KNOWN)} />
          <ul className="link-list">
            <li>
              <RouteLink to={{ name: 'identity-imports', tenantId }}>{t('importJob.backToList')}</RouteLink>
            </li>
            <Permitted operation="startIdentityImport" tenantId={tenantId}>
              <li>
                <RouteLink to={{ name: 'identity-import-new', tenantId }}>{t('importJob.another')}</RouteLink>
              </li>
            </Permitted>
          </ul>
        </>
      )}
    </>
  );
}
