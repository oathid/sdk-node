import { useState, type FormEvent } from 'react';
import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import type { AuditEvent } from '../api/types';
import { PageHeading, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { TextField } from '../components/fields';
import { formatTime, formatValue } from '../format';

interface Filters {
  actor: string;
  target: string;
  action: string;
  since: string;
  until: string;
}

const EMPTY: Filters = { actor: '', target: '', action: '', since: '', until: '' };

/** Change a datetime-local value, read as UTC, to RFC 3339. */
function toRfc3339(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}Z`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

const columns: Column<AuditEvent>[] = [
  { header: 'Time', cell: (e) => <time dateTime={e.time}>{formatTime(e.time)}</time> },
  { header: 'Action', cell: (e) => <code>{formatValue(e.action)}</code> },
  { header: 'Actor', cell: (e) => <span className="break">{formatValue(e.actor)}</span> },
  { header: 'Target', cell: (e) => <span className="break">{formatValue(e.target)}</span> },
  {
    header: 'Cause codes',
    cell: (e) =>
      Array.isArray(e.cause_codes) && e.cause_codes.length > 0 ? (
        <ul className="plain-list">
          {e.cause_codes.map((code) => (
            <li key={code}>
              <code>{code}</code>
            </li>
          ))}
        </ul>
      ) : (
        '—'
      ),
  },
  { header: 'IP address', cell: (e) => formatValue(e.ip_address) },
  { header: 'ID', cell: (e) => <code>{e.id}</code> },
];

export function AuditEventsPage({ tenantId }: { tenantId: string }) {
  usePageTitle('Audit events');
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [applied, setApplied] = useState<Filters>(EMPTY);
  const list = usePagedList<AuditEvent>(
    (cursor, signal) =>
      api.listAuditEvents(
        tenantId,
        {
          limit: PAGE_SIZE,
          cursor,
          actor: applied.actor || undefined,
          target: applied.target || undefined,
          action: applied.action || undefined,
          since: toRfc3339(applied.since),
          until: toRfc3339(applied.until),
        },
        signal,
      ),
    [tenantId, applied],
  );
  const active = Object.values(applied).some(Boolean);

  function set(name: keyof Filters) {
    return (value: string) => setDraft((current) => ({ ...current, [name]: value }));
  }

  function apply(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setApplied({
      actor: draft.actor.trim(),
      target: draft.target.trim(),
      action: draft.action.trim(),
      since: draft.since,
      until: draft.until,
    });
  }

  function clear(): void {
    setDraft(EMPTY);
    setApplied(EMPTY);
  }

  return (
    <>
      <PageHeading>Audit events</PageHeading>
      <p className="lead">Audit events record the changes and sign-in activity in this tenant.</p>
      <form className="filters filters-grid" onSubmit={apply} noValidate role="search" aria-label="Filter audit events">
        <TextField id="actor" label="Actor" value={draft.actor} onChange={set('actor')} hint="The ID of the actor, for example an identity ID or an API key ID." />
        <TextField id="target" label="Target" value={draft.target} onChange={set('target')} hint="The ID of the target resource." />
        <TextField id="action" label="Action" value={draft.action} onChange={set('action')} hint="For example, identity.created." />
        <TextField id="since" label="Since (UTC)" type="datetime-local" value={draft.since} onChange={set('since')} />
        <TextField id="until" label="Until (UTC)" type="datetime-local" value={draft.until} onChange={set('until')} />
        <div className="form-actions">
          <button type="submit" className="button button-primary">
            Apply filters
          </button>
          {active && (
            <button type="button" className="button button-secondary" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
      </form>
      <PagedTable list={list} caption="Audit events" columns={columns} rowKey={(e) => e.id} noun="audit events" />
    </>
  );
}
