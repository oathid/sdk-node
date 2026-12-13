import { useRef, useState, type FormEvent } from 'react';
import { AdminApiError, apiRequest, isAbortError, toApiError } from '../api/client';
import { API_KEY_PREFIX } from '../auth';
import { ErrorAlert, PageHeading, usePageTitle } from '../components/common';
import { TextField } from '../components/fields';

interface SignInPageProps {
  message: string | null;
  onSignedIn: (key: string) => void;
}

export function SignInPage({ message, onSignedIn }: SignInPageProps) {
  usePageTitle('Sign in');
  const [key, setKey] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [apiError, setApiError] = useState<AdminApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function fail(text: string): void {
    setFieldError(text);
    inputRef.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy) return;
    setApiError(null);
    const value = key.trim();
    if (!value) return fail('Type the API key.');
    if (!value.startsWith(API_KEY_PREFIX)) return fail(`The key must start with ${API_KEY_PREFIX}.`);
    setFieldError(undefined);
    setBusy(true);
    try {
      // Validate the key with a small request.
      await apiRequest('/tenants', { query: { limit: '1' }, apiKey: value, redirectOn401: false });
      setBusy(false);
      onSignedIn(value);
    } catch (err) {
      setBusy(false);
      if (isAbortError(err)) return;
      const error = toApiError(err);
      if (error.status === 401) fail('The key is not correct.');
      else if (error.status === 403) fail('The key does not give access to the Admin API.');
      setApiError(error);
    }
  }

  return (
    <div className="sign-in">
      <PageHeading>Sign in</PageHeading>
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      <p>Type an Admin API key to sign in.</p>
      <form onSubmit={submit} noValidate className="form">
        <TextField
          id="api-key"
          label="API key"
          type="password"
          value={key}
          onChange={setKey}
          required
          autoComplete="off"
          spellCheck={false}
          hint={`The key starts with ${API_KEY_PREFIX}. This browser tab keeps the key until you sign out or close the tab.`}
          error={fieldError}
          inputRef={inputRef}
        />
        {apiError && <ErrorAlert error={apiError} heading="The sign-in failed." />}
        <div className="form-actions">
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? 'Signing in' : 'Sign in'}
          </button>
        </div>
      </form>
    </div>
  );
}
