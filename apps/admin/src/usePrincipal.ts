import { useCallback, useEffect, useState } from 'react';
import { AdminApiError, isAbortError, toApiError } from './api/client';
import { readPrincipal, type Principal } from './api/principal';

/**
 * The credential of the API key of the session. The app keeps it in memory only, never
 * in storage. `principal: null` means that the server does not give the credential.
 */
export type PrincipalState =
  | { status: 'loading' }
  | { status: 'ok'; principal: Principal | null }
  | { status: 'error'; error: AdminApiError };

export interface PrincipalSession {
  state: PrincipalState;
  /** Keep the credential that the sign-in read. */
  set: (principal: Principal | null) => void;
  /** Forget the credential, for example at the sign-out. */
  clear: () => void;
  /** Read the credential again after an error. */
  retry: () => void;
}

/**
 * Read `GET /me` when the session has a key and no credential, for example after a reload
 * of the page. A 401 response calls the handler of the API client: the app signs out.
 */
export function usePrincipal(apiKey: string | null): PrincipalSession {
  const [state, setState] = useState<PrincipalState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const known = state.status === 'ok';
  const failed = state.status === 'error';

  useEffect(() => {
    if (!apiKey || known || failed) return;
    const controller = new AbortController();
    readPrincipal({ signal: controller.signal }).then(
      (principal) => {
        if (!controller.signal.aborted) setState({ status: 'ok', principal });
      },
      (error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        // The 401 handler of the API client signs out and forgets the credential. Keep that state.
        if (error instanceof AdminApiError && error.status === 401) return;
        setState({ status: 'error', error: toApiError(error) });
      },
    );
    return () => controller.abort();
  }, [apiKey, known, failed, attempt]);

  const set = useCallback((principal: Principal | null) => setState({ status: 'ok', principal }), []);
  const clear = useCallback(() => setState({ status: 'loading' }), []);
  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);
  return { state, set, clear, retry };
}
