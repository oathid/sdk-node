import { useRef, useState, type FormEvent } from 'react';
import { AdminApiError, apiRequest, isAbortError, toApiError } from '../api/client';
import { readPrincipal, type Principal } from '../api/principal';
import { API_KEY_PREFIX } from '../auth';
import { ErrorAlert, PageHeading, usePageTitle } from '../components/common';
import { TextField } from '../components/fields';
import { t } from '../i18n';

interface SignInPageProps {
  message: string | null;
  onSignedIn: (key: string, principal: Principal | null) => void;
}

export function SignInPage({ message, onSignedIn }: SignInPageProps) {
  usePageTitle(t('signIn.title'));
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
    if (!value) return fail(t('signIn.keyMissing'));
    if (!value.startsWith(API_KEY_PREFIX)) return fail(t('signIn.keyPrefix', { prefix: API_KEY_PREFIX }));
    setFieldError(undefined);
    setBusy(true);
    try {
      // Validate the key and read its name and role (GET /me). Each role can do this request.
      // A server without GET /me sends 404: then validate the key with a small list request.
      const principal = await readPrincipal({ apiKey: value, redirectOn401: false });
      if (principal === null) {
        await apiRequest('/tenants', { query: { limit: '1' }, apiKey: value, redirectOn401: false });
      }
      setBusy(false);
      onSignedIn(value, principal);
    } catch (err) {
      setBusy(false);
      if (isAbortError(err)) return;
      const error = toApiError(err);
      if (error.status === 401) fail(t('signIn.keyWrong'));
      else if (error.status === 403) fail(t('signIn.keyForbidden'));
      setApiError(error);
    }
  }

  return (
    <div className="sign-in">
      <PageHeading>{t('signIn.title')}</PageHeading>
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      <p>{t('signIn.intro')}</p>
      <form onSubmit={submit} noValidate className="form">
        <TextField
          id="api-key"
          label={t('signIn.keyLabel')}
          type="password"
          value={key}
          onChange={setKey}
          required
          autoComplete="off"
          spellCheck={false}
          hint={t('signIn.keyHint', { prefix: API_KEY_PREFIX })}
          error={fieldError}
          inputRef={inputRef}
        />
        {apiError && <ErrorAlert error={apiError} heading={t('signIn.failed')} />}
        <div className="form-actions">
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? t('signIn.busy') : t('signIn.submit')}
          </button>
        </div>
      </form>
    </div>
  );
}
