import { useState, type FormEvent } from 'react';
import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import type { Identity } from '../api/types';
import { ButtonLink, PageHeading, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { TextField } from '../components/fields';
import { formatTime, formatValue, identityLabel } from '../format';
import { routeHref } from '../router';

export function IdentitiesPage({ tenantId }: { tenantId: string }) {
  usePageTitle('Identities');
  const [draft, setDraft] = useState('');
  const [identifier, setIdentifier] = useState('');
  const list = usePagedList<Identity>(
    (cursor, signal) =>
      api.listIdentities(tenantId, { limit: PAGE_SIZE, cursor, identifier: identifier || undefined }, signal),
    [tenantId, identifier],
  );
  const columns: Column<Identity>[] = [
    {
      header: 'Identifier',
      cell: (i) => <a href={routeHref({ name: 'identity', tenantId, identityId: i.id })}>{identityLabel(i)}</a>,
    },
    { header: 'State', cell: (i) => formatValue(i.state) },
    { header: 'Lock', cell: (i) => (i.lock ? `Locked until ${formatTime(i.lock.until)}` : 'Not locked') },
    { header: 'ID', cell: (i) => <code>{i.id}</code> },
    { header: 'Created', cell: (i) => <time dateTime={i.created_at}>{formatTime(i.created_at)}</time> },
    { header: 'Updated', cell: (i) => <time dateTime={i.updated_at}>{formatTime(i.updated_at)}</time> },
  ];

  function search(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setIdentifier(draft.trim());
  }

  function clear(): void {
    setDraft('');
    setIdentifier('');
  }

  return (
    <>
      <div className="page-head">
        <PageHeading>Identities</PageHeading>
        <ButtonLink to={{ name: 'identity-new', tenantId }}>Create identity</ButtonLink>
      </div>
      <p className="lead">An identity is a user of this tenant.</p>
      <form className="filters" onSubmit={search} noValidate role="search" aria-label="Find identities">
        <TextField
          id="identifier"
          label="Identifier"
          type="search"
          value={draft}
          onChange={setDraft}
          hint="Type an email address or another identifier."
          autoComplete="off"
          spellCheck={false}
        />
        <div className="form-actions">
          <button type="submit" className="button button-primary">
            Search
          </button>
          {identifier && (
            <button type="button" className="button button-secondary" onClick={clear}>
              Clear search
            </button>
          )}
        </div>
      </form>
      {identifier && (
        <p className="filter-summary">
          Results for <strong>{identifier}</strong>.
        </p>
      )}
      <PagedTable list={list} caption="Identities" columns={columns} rowKey={(i) => i.id} noun="identities" />
    </>
  );
}
