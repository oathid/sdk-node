import type { AdminApiError } from '../api/client';
import { t } from '../i18n';

/** Show the problem of a failed submit. It can get the focus. */
export function FormError({ error, unmatched }: { error: AdminApiError | null; unmatched: string[] }) {
  if (!error) return null;
  return (
    <div id="form-error" role="alert" tabIndex={-1} className="alert alert-error">
      <p className="alert-title">{t('form.notCreated')}</p>
      <p>{error.title}</p>
      {error.detail && <p>{error.detail}</p>}
      {error.fieldErrors.length > 0 && <p>{t('form.correctFields')}</p>}
      {unmatched.length > 0 && (
        <ul>
          {unmatched.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
      <dl className="alert-meta">
        {error.status > 0 && (
          <div>
            <dt>{t('common.status')}</dt>
            <dd>{error.status}</dd>
          </div>
        )}
        {error.code && (
          <div>
            <dt>{t('common.code')}</dt>
            <dd>
              <code>{error.code}</code>
            </dd>
          </div>
        )}
        {error.traceId && (
          <div>
            <dt>{t('common.traceId')}</dt>
            <dd>
              <code>{error.traceId}</code>
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
