import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toApiError, type AdminApiError } from '../api/client';
import { connectionsApi, NDJSON } from '../api/connections';
import { ErrorAlert, PageHeading, usePageTitle } from '../components/common';
import { Confirm } from '../components/Confirm';
import { describedBy } from '../components/fields';
import { FormError } from '../components/FormError';
import { RouteLink } from '../components/Permitted';
import { maxImportSize, validateImportFile } from '../identity-imports';
import { t } from '../i18n';
import { navigate, routeHref } from '../router';

/** The status of the problem `payload_too_large`. A proxy can also send it, without a problem document. */
const PAYLOAD_TOO_LARGE = 413;

/** The statuses of an import from the directory that make no job: `conflict` and `service_unavailable`. */
const DIRECTORY_CONFLICT = 409;
const DIRECTORY_UNAVAILABLE = 503;

/**
 * Start an import of the accounts of the directory module of the tenant (oathid/sdk-node#107).
 * A confirmation tells the effect first. The POST sends the JSON body {"source": "directory"}
 * with an Idempotency-Key for each attempt. After the 202 response, the page opens the job. A 409
 * or 503 response makes no job: the alert tells the next action, and the problem details.
 */
function DirectoryImport({ tenantId, mounted }: { tenantId: string; mounted: { current: boolean } }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AdminApiError | null>(null);
  const [focus, setFocus] = useState<'start' | 'error' | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (focus === 'start') startRef.current?.focus();
    if (focus === 'error') document.getElementById('directory-import-error')?.focus();
    if (focus) setFocus(null);
  }, [focus]);

  function start(): void {
    if (busy) return;
    setBusy(true);
    // One idempotency key for each attempt. An error of randomUUID also goes to the error handler.
    Promise.resolve()
      .then(() => connectionsApi.startDirectoryImport(tenantId, crypto.randomUUID()))
      .then(
        (job) => {
          if (mounted.current) navigate({ name: 'identity-import', tenantId, importId: job.id });
        },
        (err: unknown) => {
          if (!mounted.current) return;
          setBusy(false);
          setConfirming(false);
          setError(toApiError(err));
          setFocus('error');
        },
      );
  }

  return (
    <section aria-labelledby="import-directory-heading" className="form">
      <h2 id="import-directory-heading">{t('importNew.directory.heading')}</h2>
      <p>{t('importNew.directory.text')}</p>
      {confirming ? (
        <Confirm
          id="directory-import"
          title={t('importNew.directory.confirmTitle')}
          confirmLabel={t('importNew.directory.confirm')}
          busyLabel={t('importNew.directory.busy')}
          busy={busy}
          error={null}
          errorHeading={t('importNew.notStarted')}
          onConfirm={start}
          onCancel={() => {
            setConfirming(false);
            setFocus('start');
          }}
        >
          <p>{t('importNew.directory.effect')}</p>
        </Confirm>
      ) : (
        <div className="form-actions">
          <button
            ref={startRef}
            type="button"
            className="button button-secondary"
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            {t('importNew.directory.start')}
          </button>
        </div>
      )}
      {error && (
        <div id="directory-import-error" tabIndex={-1}>
          <ErrorAlert error={error} heading={t('importNew.notStarted')}>
            {error.status === DIRECTORY_CONFLICT && (
              <>
                <p>{t('importNew.directory.conflict')}</p>
                <p>
                  <RouteLink to={{ name: 'modules', tenantId }}>{t('importNew.directory.openModules')}</RouteLink>
                </p>
              </>
            )}
            {error.status === DIRECTORY_UNAVAILABLE && <p>{t('importNew.directory.unavailable')}</p>}
          </ErrorAlert>
        </div>
      )}
    </section>
  );
}

/**
 * Upload an NDJSON file and start an identity import. The POST sends the file as it is, with
 * an Idempotency-Key for each submit. After the 202 response, the page opens the job. The page
 * also starts an import from the directory module of the tenant (DirectoryImport).
 */
export function IdentityImportNewPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('importNew.title'));
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | undefined>(undefined);
  const [apiError, setApiError] = useState<AdminApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Move the focus after React shows the new state.
  useEffect(() => {
    if (focusId) {
      document.getElementById(focusId)?.focus();
      setFocusId(null);
    }
  }, [focusId]);

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (busy) return;
    setApiError(null);
    const local = validateImportFile(file);
    setFileError(local);
    if (local || !file) {
      setFocusId('file');
      return;
    }
    setBusy(true);
    // One idempotency key for each submit attempt.
    connectionsApi.startIdentityImport(tenantId, file, crypto.randomUUID()).then(
      (job) => {
        if (mounted.current) navigate({ name: 'identity-import', tenantId, importId: job.id });
      },
      (err: unknown) => {
        if (!mounted.current) return;
        setBusy(false);
        const error = toApiError(err);
        setApiError(error);
        if (error.status === PAYLOAD_TOO_LARGE || error.code === 'payload_too_large') {
          setFileError(t('importNew.error.tooLargeServer', { max: maxImportSize() }));
          setFocusId('file');
        } else {
          setFocusId('form-error');
        }
      },
    );
  }

  const hint = t('importNew.fileHint', { max: maxImportSize() });
  return (
    <>
      <PageHeading>{t('importNew.title')}</PageHeading>
      <form onSubmit={onSubmit} noValidate className="form" aria-labelledby="import-form-heading">
        <h2 id="import-form-heading">{t('importNew.formHeading')}</h2>
        <p className="lead">{t('importNew.lead')}</p>
        <div className={fileError ? 'field field-invalid' : 'field'}>
          <label htmlFor="file">
            {t('importNew.file')}
            <span className="required">{t('field.required')}</span>
          </label>
          <p id="file-hint" className="hint">
            {hint}
          </p>
          <input
            id="file"
            name="file"
            type="file"
            accept={`.ndjson,.jsonl,${NDJSON}`}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setFileError(undefined);
            }}
            aria-required
            aria-invalid={fileError ? true : undefined}
            aria-describedby={describedBy('file', hint, fileError)}
          />
          {fileError && (
            <p id="file-error" className="field-error">
              <span className="visually-hidden">{t('field.errorPrefix')}</span>
              {fileError}
            </p>
          )}
        </div>
        <FormError error={apiError} unmatched={[]} title={t('importNew.notStarted')} />
        <div className="form-actions">
          <button type="submit" className="button button-primary" aria-disabled={busy || undefined}>
            {busy ? t('importNew.busy') : t('importNew.submit')}
          </button>
          <a className="button button-secondary" href={routeHref({ name: 'identity-imports', tenantId })}>
            {t('common.cancel')}
          </a>
        </div>
      </form>
      <DirectoryImport tenantId={tenantId} mounted={mounted} />
    </>
  );
}
