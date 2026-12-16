import { useEffect, type ReactNode } from 'react';
import type { AdminApiError } from '../api/client';
import { formatTime } from '../format';
import { t } from '../i18n';
import type { Route } from '../router';
import { RouteLink } from './Permitted';

/** Set the document title of the page. */
export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = t('app.pageTitle', { title });
  }, [title]);
}

/** The one h1 of a page. The app moves the focus to it when the route changes. */
export function PageHeading({ children }: { children: ReactNode }) {
  return <h1 tabIndex={-1}>{children}</h1>;
}

export function Loading({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="status">
      {children}
    </p>
  );
}

/**
 * Show an API error. Show the title, the code and the trace ID. The children are a text of the
 * app after the heading, for example the next action. The title and the detail of a problem of
 * the server are data in the language of the server: the pseudo-locales do not change them.
 */
export function ErrorAlert({ error, heading, children }: { error: AdminApiError; heading?: string; children?: ReactNode }) {
  const serverTitle = error.status > 0 && typeof error.problem.title === 'string' && error.problem.title !== '';
  const title = serverTitle ? <Data>{error.title}</Data> : error.title;
  return (
    <div role="alert" className="alert alert-error">
      <p className="alert-title">{heading ?? title}</p>
      {children}
      {heading && <p>{title}</p>}
      {error.detail && <p>{error.status > 0 ? <Data>{error.detail}</Data> : error.detail}</p>}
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

/** A primary button that opens a page, for example a create form. It shows nothing if the role cannot open the page. */
export function ButtonLink({ to, children }: { to: Route; children: ReactNode }) {
  return (
    <RouteLink className="button button-primary" to={to}>
      {children}
    </RouteLink>
  );
}

/** Show a list of name and value pairs. */
export function Properties({ items }: { items: Array<[string, ReactNode]> }) {
  return (
    <dl className="properties">
      {items.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A data value from the API, for example an ID or a name. It is not translated. */
export function Data({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span translate="no" className={className}>
      {children}
    </span>
  );
}

/** A time from the API, in the UI locale. */
export function Time({ value }: { value: string | null | undefined }) {
  return (
    <time dateTime={value ?? undefined} translate="no">
      {formatTime(value)}
    </time>
  );
}

export function JsonView({ value }: { value: unknown }) {
  return (
    <pre className="json">
      <code>{JSON.stringify(value, null, 2)}</code>
    </pre>
  );
}

/** Show the fields that the app does not know. The API can add fields. */
export function OtherFields({ fields }: { fields: Record<string, unknown> }) {
  if (Object.keys(fields).length === 0) return null;
  return (
    <section aria-labelledby="other-fields-heading">
      <h2 id="other-fields-heading">{t('common.otherFields')}</h2>
      <JsonView value={fields} />
    </section>
  );
}
