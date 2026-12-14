import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { AdminApiError, isAbortError, toApiError, type Tagged } from './client';
import type { ListResponse } from './types';

export type LoadState<T> =
  | { status: 'loading' }
  | { status: 'ok'; data: T }
  | { status: 'error'; error: AdminApiError };

/** Load one item. Load it again when a dependency changes. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, deps: DependencyList): LoadState<T> {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: 'ok', data });
      },
      (error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setState({ status: 'error', error: toApiError(error) });
      },
    );
    return () => controller.abort();
    // The caller gives the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

export interface PagedList<T> {
  status: 'loading' | 'ok' | 'error';
  items: T[];
  error: AdminApiError | null;
  hasMore: boolean;
  loadingMore: boolean;
  moreError: AdminApiError | null;
  loadMore: () => void;
}

/** Load a list page by page. Start again when a dependency changes. */
export function usePagedList<T>(
  load: (cursor: string | undefined, signal: AbortSignal) => Promise<ListResponse<T>>,
  deps: DependencyList,
): PagedList<T> {
  const [status, setStatus] = useState<PagedList<T>['status']>('loading');
  const [items, setItems] = useState<T[]>([]);
  const [error, setError] = useState<AdminApiError | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<AdminApiError | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus('loading');
    setItems([]);
    setError(null);
    setCursor(null);
    setLoadingMore(false);
    setMoreError(null);
    loadRef.current(undefined, controller.signal).then(
      (page) => {
        if (controller.signal.aborted) return;
        setItems(Array.isArray(page?.data) ? page.data : []);
        setCursor(page?.next_cursor ?? null);
        setStatus('ok');
      },
      (err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setError(toApiError(err));
        setStatus('error');
      },
    );
    return () => controller.abort();
    // The caller gives the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const loadMore = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller || !cursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    loadRef.current(cursor, controller.signal).then(
      (page) => {
        if (controller.signal.aborted) return;
        setItems((current) => current.concat(Array.isArray(page?.data) ? page.data : []));
        setCursor(page?.next_cursor ?? null);
        setLoadingMore(false);
      },
      (err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setMoreError(toApiError(err));
        setLoadingMore(false);
      },
    );
  }, [cursor, loadingMore]);

  return { status, items, error, hasMore: cursor !== null, loadingMore, moreError, loadMore };
}

export interface TaggedResource<T> {
  /** The state of the first load. After it, `data` is the newest version that the page knows. */
  state: LoadState<Tagged<T>>;
  /** Load the current version again. Resolve with it, or reject with the error. On an error, the state keeps the version that it has. */
  reload: () => Promise<Tagged<T>>;
  /** Keep a newer version, for example the response of an update. */
  replace: (next: Tagged<T>) => void;
}

/**
 * Load one configuration resource with its ETag. Load it again when a dependency changes.
 * The edit form sends the ETag in If-Match, and loads the resource again after a 412 response.
 */
export function useTaggedResource<T>(load: (signal: AbortSignal) => Promise<Tagged<T>>, deps: DependencyList): TaggedResource<T> {
  const [state, setState] = useState<LoadState<Tagged<T>>>({ status: 'loading' });
  const loadRef = useRef(load);
  loadRef.current = load;
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ status: 'loading' });
    loadRef.current(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: 'ok', data });
      },
      (error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setState({ status: 'error', error: toApiError(error) });
      },
    );
    return () => controller.abort();
    // The caller gives the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const reload = useCallback(async (): Promise<Tagged<T>> => {
    const controller = controllerRef.current ?? new AbortController();
    try {
      const data = await loadRef.current(controller.signal);
      if (!controller.signal.aborted) setState({ status: 'ok', data });
      return data;
    } catch (error) {
      throw isAbortError(error) ? error : toApiError(error);
    }
  }, []);

  const replace = useCallback((next: Tagged<T>) => setState({ status: 'ok', data: next }), []);

  return { state, reload, replace };
}
