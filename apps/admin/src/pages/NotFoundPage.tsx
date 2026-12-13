import { PageHeading, usePageTitle } from '../components/common';
import { routeHref } from '../router';

export function NotFoundPage() {
  usePageTitle('Page not found');
  return (
    <>
      <PageHeading>Page not found</PageHeading>
      <p>This page does not exist.</p>
      <p>
        <a href={routeHref({ name: 'tenants' })}>Go to the list of tenants</a>
      </p>
    </>
  );
}
