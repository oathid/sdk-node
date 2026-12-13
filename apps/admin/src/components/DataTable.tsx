import type { ReactNode } from 'react';
import type { PagedList } from '../api/hooks';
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
  /** For example "tenants". */
  noun: string;
}

/** Show a list with the loading, error and empty states, and a "Load more" button. */
export function PagedTable<T>({ list, caption, columns, rowKey, noun }: PagedTableProps<T>) {
  if (list.status === 'loading') return <Loading>Loading {noun}.</Loading>;
  if (list.status === 'error' && list.error) return <ErrorAlert error={list.error} heading={`Cannot load the ${noun}.`} />;
  if (list.items.length === 0) return <p className="empty">No {noun} found.</p>;
  return (
    <>
      <DataTable caption={caption} columns={columns} items={list.items} rowKey={rowKey} />
      <div className="list-footer">
        <p className="list-count">
          Showing {list.items.length} {noun}.
        </p>
        {list.hasMore && (
          <button type="button" className="button button-secondary" onClick={list.loadMore} disabled={list.loadingMore}>
            {list.loadingMore ? 'Loading more' : `Load more ${noun}`}
          </button>
        )}
      </div>
      {list.loadingMore && <Loading>Loading more {noun}.</Loading>}
      {list.moreError && <ErrorAlert error={list.moreError} heading={`Cannot load more ${noun}.`} />}
    </>
  );
}
