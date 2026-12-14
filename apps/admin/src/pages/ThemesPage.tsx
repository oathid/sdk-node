import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import type { Theme } from '../api/types';
import { ButtonLink, PageHeading, Time, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { t } from '../i18n';
import { hasDarkColors } from '../theme-form';
import { routeHref } from '../router';

export function ThemesPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('themes.title'));
  const list = usePagedList<Theme>(
    (cursor, signal) => api.listThemes(tenantId, { limit: PAGE_SIZE, cursor }, signal),
    [tenantId],
  );
  const columns: Column<Theme>[] = [
    {
      header: t('col.name'),
      cell: (theme) => (
        <a href={routeHref({ name: 'theme', tenantId, themeId: theme.id })} translate="no">
          {theme.name || theme.id}
        </a>
      ),
    },
    {
      header: t('col.appliesTo'),
      cell: (theme) =>
        theme.client_id ? (
          <a href={routeHref({ name: 'client', tenantId, clientId: theme.client_id })} translate="no">
            {theme.client_id}
          </a>
        ) : (
          t('themes.tenantDefault')
        ),
    },
    { header: t('col.darkColors'), cell: (theme) => (hasDarkColors(theme) ? t('common.yes') : t('common.no')) },
    { header: t('col.id'), cell: (theme) => <code>{theme.id}</code> },
    { header: t('col.updated'), cell: (theme) => <Time value={theme.updated_at} /> },
  ];
  return (
    <>
      <div className="page-head">
        <PageHeading>{t('themes.title')}</PageHeading>
        <ButtonLink to={{ name: 'theme-new', tenantId }}>{t('themes.create')}</ButtonLink>
      </div>
      <p className="lead">{t('themes.lead')}</p>
      <div className="table-scroll">
        <PagedTable list={list} caption={t('themes.caption')} columns={columns} rowKey={(theme) => theme.id} texts="themes" />
      </div>
    </>
  );
}
