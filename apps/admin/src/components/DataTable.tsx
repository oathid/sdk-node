import type { ReactNode } from 'react';
import type { PagedList } from '../api/hooks';
import { formatNumber } from '../format';
import { t } from '../i18n';
import { ErrorAlert, Loading } from './common';

export interface Column<T> {
  header: string;
  cell: (item: T) => ReactNode;
}

interface DataTableProps<T> {
  caption: string;
  columns: Column<T>[];
  items: T[];
  rowKey: (item: T, index: number) => string;
  captionVisible?: boolean;
}

export function DataTable<T>({ caption, columns, items, rowKey, captionVisible = false }: DataTableProps<T>) {
  return (
    <table className="data-table">
      <caption className={captionVisible ? undefined : 'visually-hidden'}>{caption}</caption>
      <thead>
        <tr>
          {columns.map((c) => (
            <th scope="col" key={c.header}>
              {c.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((item, index) => (
          <tr key={rowKey(item, index)}>
            {columns.map((c) => (
              <td key={c.header}>{c.cell(item)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface PagedTableProps<T> {
  list: PagedList<T>;
  caption: string;
  columns: Column<T>[];
  rowKey: (item: T, index: number) => string;
  /** The key group of the list texts, for example "tenants" for the keys "list.tenants.*". */
  texts: 'tenants' | 'clients' | 'identities' | 'auditEvents' | 'themes' | 'webhooks';
}

/** Show a list with the loading, error and empty states, and a "Load more" button. */
export function PagedTable<T>({ list, caption, columns, rowKey, texts }: PagedTableProps<T>) {
  const text = (name: string, values?: Record<string, string>) => t(`list.${texts}.${name}`, values);
  if (list.status === 'loading') return <Loading>{text('loading')}</Loading>;
  if (list.status === 'error' && list.error) return <ErrorAlert error={list.error} heading={text('error')} />;
  if (list.items.length === 0) return <p className="empty">{text('empty')}</p>;
  return (
    <>
      <DataTable caption={caption} columns={columns} items={list.items} rowKey={rowKey} />
      <div className="list-footer">
        <p className="list-count">
          {text('count', { count: formatNumber(list.items.length) })}
        </p>
        {list.hasMore && (
          <button type="button" className="button button-secondary" onClick={list.loadMore} disabled={list.loadingMore}>
            {list.loadingMore ? t('common.loadingMore') : text('loadMore')}
          </button>
        )}
      </div>
      {list.loadingMore && <Loading>{text('loadingMore')}</Loading>}
      {list.moreError && <ErrorAlert error={list.moreError} heading={text('moreError')} />}
    </>
  );
}
