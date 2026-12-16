import { PageHeading, usePageTitle } from '../components/common';
import { usePermissions } from '../components/Permitted';
import { t } from '../i18n';
import { routeHref, type Route } from '../router';

const START: Route = { name: 'tenants' };

/**
 * The page for a route that the role of the API key cannot open, for example a link from
 * a different person. The app shows no link to such a page. The link goes to the start
 * page. Each role of the contract can open it. For an unknown role, the start page is this
 * page, thus the page shows no link to it.
 */
export function NotPermittedPage() {
  usePageTitle(t('notPermitted.title'));
  const start = usePermissions().canOpen(START);
  return (
    <>
      <PageHeading>{t('notPermitted.title')}</PageHeading>
      <p>{t('notPermitted.text')}</p>
      {start && (
        <p>
          <a href={routeHref(START)}>{t('notPermitted.link')}</a>
        </p>
      )}
    </>
  );
}
