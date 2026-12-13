import { useState, type FormEvent } from 'react';
import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import type { AuditEvent } from '../api/types';
import { Data, PageHeading, Time, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { TextField } from '../components/fields';
import { formatValue } from '../format';
import { t } from '../i18n';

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

const columns = (): Column<AuditEvent>[] => [
  { header: t('col.time'), cell: (e) => <Time value={e.time} /> },
  { header: t('col.action'), cell: (e) => <code>{formatValue(e.action)}</code> },
  { header: t('col.actor'), cell: (e) => <Data className="break">{formatValue(e.actor)}</Data> },
  { header: t('col.target'), cell: (e) => <Data className="break">{formatValue(e.target)}</Data> },
  {
    header: t('col.causeCodes'),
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
  { header: t('col.ipAddress'), cell: (e) => <Data>{formatValue(e.ip_address)}</Data> },
  { header: t('col.id'), cell: (e) => <code>{e.id}</code> },
];

export function AuditEventsPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('audit.title'));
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
      <PageHeading>{t('audit.title')}</PageHeading>
      <p className="lead">{t('audit.lead')}</p>
      <form className="filters filters-grid" onSubmit={apply} noValidate role="search" aria-label={t('audit.filterLabel')}>
        <TextField id="actor" label={t('col.actor')} value={draft.actor} onChange={set('actor')} hint={t('audit.actorHint')} />
        <TextField id="target" label={t('col.target')} value={draft.target} onChange={set('target')} hint={t('audit.targetHint')} />
        <TextField id="action" label={t('col.action')} value={draft.action} onChange={set('action')} hint={t('audit.actionHint')} />
        <TextField id="since" label={t('audit.since')} type="datetime-local" value={draft.since} onChange={set('since')} />
        <TextField id="until" label={t('audit.until')} type="datetime-local" value={draft.until} onChange={set('until')} />
        <div className="form-actions">
          <button type="submit" className="button button-primary">
            {t('audit.apply')}
          </button>
          {active && (
            <button type="button" className="button button-secondary" onClick={clear}>
              {t('audit.clear')}
            </button>
          )}
        </div>
      </form>
      <PagedTable list={list} caption={t('audit.caption')} columns={columns()} rowKey={(e) => e.id} texts="auditEvents" />
    </>
  );
}
