import { ErrorAlert, Loading, PageHeading, usePageTitle } from '../components/common';
import { t } from '../i18n';
import type { PrincipalState } from '../usePrincipal';

interface PrincipalStatusPageProps {
  state: Exclude<PrincipalState, { status: 'ok' }>;
  onRetry: () => void;
  onSignOut: () => void;
}

/**
 * The page before the app knows the role of the API key, for example after a reload. The app
 * shows no action until then. The person can sign out at each time. If the app cannot read
 * the role, the person can also try again.
 */
export function PrincipalStatusPage({ state, onRetry, onSignOut }: PrincipalStatusPageProps) {
  usePageTitle(t('principal.title'));
  return (
    <div className="sign-in">
      <PageHeading>{t('principal.title')}</PageHeading>
      {state.status === 'loading' && <Loading>{t('principal.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('principal.error')} />}
      <div className="form-actions">
        {state.status === 'error' && (
          <button type="button" className="button button-primary" onClick={onRetry}>
            {t('principal.retry')}
          </button>
        )}
        <button type="button" className="button button-secondary" onClick={onSignOut}>
          {t('app.signOut')}
        </button>
      </div>
    </div>
  );
}
