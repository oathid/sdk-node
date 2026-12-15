// The rules of the identity import pages (oathid/sdk-node#15). They give the maximum size of
// the file, the check of the file before the upload, and the polling of a job.

import { useEffect, useRef, useState, type DependencyList } from 'react';
import { isAbortError, toApiError, type AdminApiError } from './api/client';
import type { LoadState } from './api/hooks';
import type { IdentityImport, IdentityImportState } from './api/types';
import { formatNumber } from './format';
import { t } from './i18n';

/** The maximum size of the body of an import, in MiB (Admin API: a larger body gets 413). */
export const MAX_IMPORT_MIB = 100;
export const MAX_IMPORT_BYTES = MAX_IMPORT_MIB * 1024 * 1024;

/** The time between two reads of a job that is not complete. */
export const POLL_INTERVAL_MS = 5000;

/** The maximum size in the UI locale, for example "100 MiB". */
export function maxImportSize(): string {
  return t('importNew.maxSize', { size: formatNumber(MAX_IMPORT_MIB) });
}

/** Do a check of the file before the upload. Return the error text, or undefined if the file can go. */
export function validateImportFile(file: { size: number } | null): string | undefined {
  if (!file) return t('importNew.error.noFile');
  if (file.size === 0) return t('importNew.error.empty');
  if (file.size > MAX_IMPORT_BYTES) return t('importNew.error.tooLarge', { max: maxImportSize() });
  return undefined;
}

/** Tell if the state of a job can change: the server did not complete the job. */
export function isActiveState(state: unknown): boolean {
  return state === 'queued' || state === 'running';
}

/**
 * The polling rule: the time until the next read of the job, or null to stop. The page reads
 * a job again while its state is `queued` or `running`.
 */
export function nextPollDelay(job: Pick<IdentityImport, 'state'> | null | undefined): number | null {
  return job && isActiveState(job.state) ? POLL_INTERVAL_MS : null;
}

/** The name of a state in the UI locale. A state that the app does not know shows as it is. */
export function importStateLabel(state: unknown): string {
  const key = `importState.${String(state)}`;
  const text = t(key);
  return text === key ? String(state) : text;
}

/**
 * The text of the status region after a change of the state, or "" if the state did not
 * change. The first read gives no text: the page shows the state.
 */
export function stateChangeText(previous: IdentityImportState | string | null, next: IdentityImportState | string): string {
  if (previous === null || previous === next) return '';
  const key = `importJob.changed.${next}`;
  const text = t(key);
  return text === key ? t('importJob.changed.other', { state: next }) : text;
}

export interface PolledImport {
  state: LoadState<IdentityImport>;
  /** The text of the status region: the last change of the state. */
  announcement: string;
  /** The error of a read after the first read. The page keeps the last version of the job. */
  pollError: AdminApiError | null;
  /** Read the job again after an error, and continue the polling. */
  retry: () => void;
}

/**
 * Load a job, and load it again while its state is `queued` or `running` (nextPollDelay).
 * The polling stops when the page closes, and after an error. `retry` starts it again.
 */
export function usePolledImport(load: (signal: AbortSignal) => Promise<IdentityImport>, deps: DependencyList): PolledImport {
  const [state, setState] = useState<LoadState<IdentityImport>>({ status: 'loading' });
  const [announcement, setAnnouncement] = useState('');
  const [pollError, setPollError] = useState<AdminApiError | null>(null);
  const [round, setRound] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const lastState = useRef<string | null>(null);

  // A different job: forget the last job, thus the page shows no data and no announcement of it.
  useEffect(() => {
    lastState.current = null;
    setState({ status: 'loading' });
    setAnnouncement('');
    setPollError(null);
    // The caller gives the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      loadRef.current(controller.signal).then(
        (job) => {
          if (controller.signal.aborted) return;
          const text = stateChangeText(lastState.current, job.state);
          lastState.current = job.state;
          if (text) setAnnouncement(text);
          setState({ status: 'ok', data: job });
          setPollError(null);
          const delay = nextPollDelay(job);
          if (delay !== null) timer = setTimeout(read, delay);
        },
        (error: unknown) => {
          if (controller.signal.aborted || isAbortError(error)) return;
          const apiError = toApiError(error);
          // Without a version of the job, the page shows the error in place of the job.
          if (lastState.current === null) setState({ status: 'error', error: apiError });
          else setPollError(apiError);
        },
      );
    };
    read();
    return () => {
      controller.abort();
      if (timer !== undefined) clearTimeout(timer);
    };
    // The caller gives the dependencies. A retry starts a new round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, round]);

  return { state, announcement, pollError, retry: () => setRound((value) => value + 1) };
}
