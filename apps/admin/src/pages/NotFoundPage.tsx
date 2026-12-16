import { PageHeading, usePageTitle } from '../components/common';
import { usePermissions } from '../components/Permitted';
import { t } from '../i18n';
import { routeHref, type Route } from '../router';

const START: Route = { name: 'tenants' };

/**
 * The page for a route that does not exist, and for a tenant that the API key cannot use. The
 * link goes to the list of the tenants, if the role can open it.
 */
export function NotFoundPage() {
  usePageTitle(t('notFound.title'));
  const start = usePermissions().canOpen(START);
  return (
    <>
      <PageHeading>{t('notFound.title')}</PageHeading>
      <p>{t('notFound.text')}</p>
      {start && (
        <p>
          <a href={routeHref(START)}>{t('notFound.link')}</a>
        </p>
      )}
    </>
  );
}
