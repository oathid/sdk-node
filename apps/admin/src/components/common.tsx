import { useEffect, type ReactNode } from 'react';
import type { AdminApiError } from '../api/client';
import { routeHref, type Route } from '../router';

/** Set the document title of the page. */
export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} - OathId Admin`;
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

/** Show an API error. Show the title, the code and the trace ID. */
export function ErrorAlert({ error, heading }: { error: AdminApiError; heading?: string }) {
  return (
    <div role="alert" className="alert alert-error">
      <p className="alert-title">{heading ?? error.title}</p>
      {heading && <p>{error.title}</p>}
      {error.detail && <p>{error.detail}</p>}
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

export function ButtonLink({ to, children }: { to: Route; children: ReactNode }) {
  return (
    <a className="button button-primary" href={routeHref(to)}>
      {children}
    </a>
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
      <h2 id="other-fields-heading">Other fields</h2>
      <JsonView value={fields} />
    </section>
  );
}
