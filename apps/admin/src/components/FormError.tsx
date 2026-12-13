import type { AdminApiError } from '../api/client';

/** Show the problem of a failed submit. It can get the focus. */
export function FormError({ error, unmatched }: { error: AdminApiError | null; unmatched: string[] }) {
  if (!error) return null;
  return (
    <div id="form-error" role="alert" tabIndex={-1} className="alert alert-error">
      <p className="alert-title">The item is not created.</p>
      <p>{error.title}</p>
      {error.detail && <p>{error.detail}</p>}
      {error.fieldErrors.length > 0 && <p>Correct the fields that show an error. Then try again.</p>}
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
            <dt>Status</dt>
            <dd>{error.status}</dd>
          </div>
        )}
        {error.code && (
          <div>
            <dt>Code</dt>
            <dd>
              <code>{error.code}</code>
            </dd>
          </div>
        )}
        {error.traceId && (
          <div>
            <dt>Trace ID</dt>
            <dd>
              <code>{error.traceId}</code>
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
