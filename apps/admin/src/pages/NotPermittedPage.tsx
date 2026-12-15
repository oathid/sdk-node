import { PageHeading, usePageTitle } from '../components/common';
import { t } from '../i18n';
import { routeHref } from '../router';

/**
 * The page for a route that the role of the API key cannot open, for example a link from
 * a different person. The app shows no link to such a page. The link goes to the start
 * page, which each role can open.
 */
export function NotPermittedPage() {
  usePageTitle(t('notPermitted.title'));
  return (
    <>
      <PageHeading>{t('notPermitted.title')}</PageHeading>
      <p>{t('notPermitted.text')}</p>
      <p>
        <a href={routeHref({ name: 'tenants' })}>{t('notPermitted.link')}</a>
      </p>
    </>
  );
}
