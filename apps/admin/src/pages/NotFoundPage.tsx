import { PageHeading, usePageTitle } from '../components/common';
import { t } from '../i18n';
import { routeHref } from '../router';

export function NotFoundPage() {
  usePageTitle(t('notFound.title'));
  return (
    <>
      <PageHeading>{t('notFound.title')}</PageHeading>
      <p>{t('notFound.text')}</p>
      <p>
        <a href={routeHref({ name: 'tenants' })}>{t('notFound.link')}</a>
      </p>
    </>
  );
}
