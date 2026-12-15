import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toApiError, type AdminApiError } from '../api/client';
import { connectionsApi, NDJSON } from '../api/connections';
import { PageHeading, usePageTitle } from '../components/common';
import { describedBy } from '../components/fields';
import { FormError } from '../components/FormError';
import { maxImportSize, validateImportFile } from '../identity-imports';
import { t } from '../i18n';
import { navigate, routeHref } from '../router';

/** The status of the problem `payload_too_large`. A proxy can also send it, without a problem document. */
const PAYLOAD_TOO_LARGE = 413;

/**
 * Upload an NDJSON file and start an identity import. The POST sends the file as it is, with
 * an Idempotency-Key for each submit. After the 202 response, the page opens the job.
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
        <h2 id="import-form-heading" className="visually-hidden">
          {t('importNew.formHeading')}
        </h2>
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
    </>
  );
}
