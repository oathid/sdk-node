import { useState, type FormEvent } from 'react';
import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import type { Identity } from '../api/types';
import { ButtonLink, Data, PageHeading, Time, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { TextField } from '../components/fields';
import { RouteLink } from '../components/Permitted';
import { formatTime, formatValue, identityLabel } from '../format';
import { t } from '../i18n';

export function IdentitiesPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('identities.title'));
  const [draft, setDraft] = useState('');
  const [identifier, setIdentifier] = useState('');
  const list = usePagedList<Identity>(
    (cursor, signal) =>
      api.listIdentities(tenantId, { limit: PAGE_SIZE, cursor, identifier: identifier || undefined }, signal),
    [tenantId, identifier],
  );
  const columns: Column<Identity>[] = [
    {
      header: t('col.identifier'),
      cell: (i) => (
        <RouteLink to={{ name: 'identity', tenantId, identityId: i.id }} translate="no" fallback={<Data>{identityLabel(i)}</Data>}>
          {identityLabel(i)}
        </RouteLink>
      ),
    },
    { header: t('col.state'), cell: (i) => <Data>{formatValue(i.state)}</Data> },
    {
      header: t('col.lock'),
      cell: (i) => (i.lock ? t('identity.lockedUntil', { time: formatTime(i.lock.until) }) : t('identity.notLocked')),
    },
    { header: t('col.id'), cell: (i) => <code>{i.id}</code> },
    { header: t('col.created'), cell: (i) => <Time value={i.created_at} /> },
    { header: t('col.updated'), cell: (i) => <Time value={i.updated_at} /> },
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
        <PageHeading>{t('identities.title')}</PageHeading>
        <ButtonLink to={{ name: 'identity-new', tenantId }}>{t('identities.create')}</ButtonLink>
      </div>
      <p className="lead">{t('identities.lead')}</p>
      <form className="filters" onSubmit={search} noValidate role="search" aria-label={t('identities.searchLabel')}>
        <TextField
          id="identifier"
          label={t('col.identifier')}
          type="search"
          value={draft}
          onChange={setDraft}
          hint={t('identities.identifierHint')}
          autoComplete="off"
          spellCheck={false}
        />
        <div className="form-actions">
          <button type="submit" className="button button-primary">
            {t('identities.search')}
          </button>
          {identifier && (
            <button type="button" className="button button-secondary" onClick={clear}>
              {t('identities.clear')}
            </button>
          )}
        </div>
      </form>
      {identifier && (
        <p className="filter-summary">
          {t('identities.resultsFor')}
          <strong translate="no">{identifier}</strong>
          {t('identities.resultsEnd')}
        </p>
      )}
      <PagedTable list={list} caption={t('identities.caption')} columns={columns} rowKey={(i) => i.id} texts="identities" />
    </>
  );
}
