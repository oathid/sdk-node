import type { AdminApiError } from '../api/client';
import { contrastErrors, contrastErrorText } from '../contrast';
import { Data } from './common';
import { t } from '../i18n';

/**
 * Show the problem of a failed submit. It can get the focus.
 * A theme with too little contrast gets a list of the color pairs with too little contrast (record 0023).
 */
export function FormError({ error, unmatched, title }: { error: AdminApiError | null; unmatched: string[]; title?: string }) {
  if (!error) return null;
  const contrast = contrastErrors(error.fieldErrors);
  // The title and the detail of a problem of the server are data in the language of the server.
  const serverTitle = error.status > 0 && typeof error.problem.title === 'string' && error.problem.title !== '';
  const serverDetail = error.status > 0;
  return (
    <div id="form-error" role="alert" tabIndex={-1} className="alert alert-error">
      <p className="alert-title">{title ?? t('form.notCreated')}</p>
      <p>{serverTitle ? <Data>{error.title}</Data> : error.title}</p>
      {error.detail && <p>{serverDetail ? <Data>{error.detail}</Data> : error.detail}</p>}
      {error.fieldErrors.length > 0 && <p>{t('form.correctFields')}</p>}
      {contrast.length > 0 && (
        <>
          <p id="form-error-contrast">{t('form.contrast.title')}</p>
          <ul aria-labelledby="form-error-contrast" className="contrast-list">
            {contrast.map((item, index) => (
              <li key={`${index}-${item.pointer}`}>{contrastErrorText(item)}</li>
            ))}
          </ul>
        </>
      )}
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
