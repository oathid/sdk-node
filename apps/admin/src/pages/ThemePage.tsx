import { useState } from 'react';
import { api, type Tagged } from '../api/client';
import { useTaggedResource, type TaggedResource } from '../api/hooks';
import type { Theme } from '../api/types';
import { Data, ErrorAlert, JsonView, Loading, OtherFields, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { DeletedPanel, DeleteSection, SaveActions } from '../components/editing';
import { Permitted, RouteLink } from '../components/Permitted';
import { ReadOnlyValues } from '../components/ReadOnlyValues';
import { ThemeFields } from '../components/ThemeFields';
import { useEditForm } from '../components/useEditForm';
import { unknownFields } from '../format';
import { t } from '../i18n';
import { routeHref } from '../router';
import { THEME_FIELDS, THEME_POINTERS, themePatch, themeToValues, validateTheme, type ThemeValues } from '../theme-form';

const KNOWN = [
  'id',
  'name',
  'client_id',
  'tokens',
  'tokens_dark',
  'logo_url',
  'legal_links',
  'languages',
  'texts',
  'created_at',
  'updated_at',
] as const;

function ThemeEditor({ tenantId, resource, initial }: { tenantId: string; resource: TaggedResource<Theme>; initial: Tagged<Theme> }) {
  const form = useEditForm<ThemeValues, Theme>({
    initial,
    toValues: themeToValues,
    fields: THEME_FIELDS,
    validate: validateTheme,
    pointers: THEME_POINTERS,
    submit: (values, base) => api.updateTheme(tenantId, base.data.id, themePatch(base.data, values), base.etag),
    reload: resource.reload,
    onVersion: resource.replace,
  });
  return (
    <form onSubmit={form.onSubmit} noValidate className="form form-wide" aria-labelledby="theme-edit-heading">
      <h2 id="theme-edit-heading">{t('theme.edit')}</h2>
      <ThemeFields values={form.values} set={form.set} errors={form.errors} />
      <SaveActions form={form} label={t('edit.save')} />
    </form>
  );
}

export function ThemePage({ tenantId, themeId }: { tenantId: string; themeId: string }) {
  const resource = useTaggedResource((signal) => api.getTheme(tenantId, themeId, signal), [tenantId, themeId]);
  const [deleted, setDeleted] = useState(false);
  const { state } = resource;
  const theme = state.status === 'ok' ? state.data.data : null;
  const name = theme ? theme.name || theme.id : null;
  usePageTitle(name ? t('theme.pageTitle', { name }) : t('theme.title'));

  return (
    <>
      <PageHeading>{name ? <Data>{name}</Data> : t('theme.title')}</PageHeading>
      {state.status === 'loading' && <Loading>{t('theme.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('theme.error')} />}
      {deleted && (
        <DeletedPanel text={t('theme.deleted')} link={t('theme.backToList')} href={routeHref({ name: 'themes', tenantId })} />
      )}
      {state.status === 'ok' && theme && !deleted && (
        <>
          <Properties
            items={[
              [t('col.id'), <code key="id">{theme.id}</code>],
              [
                t('col.appliesTo'),
                theme.client_id ? (
                  <RouteLink key="client" to={{ name: 'client', tenantId, clientId: theme.client_id }} translate="no" fallback={<Data>{theme.client_id}</Data>}>
                    {theme.client_id}
                  </RouteLink>
                ) : (
                  t('themes.tenantDefault')
                ),
              ],
              [t('col.created'), <Time key="created" value={theme.created_at} />],
              [t('col.updated'), <Time key="updated" value={theme.updated_at} />],
            ]}
          />
          {/* The editor uses the first version. Then it keeps the versions of its saves and reloads. */}
          <Permitted operation="updateTheme" tenantId={tenantId} fallback={<ReadOnlyValues id="theme-values" value={theme} />}>
            <ThemeEditor tenantId={tenantId} resource={resource} initial={state.data} />
          </Permitted>
          {Array.isArray(theme.legal_links) && theme.legal_links.length > 0 && (
            <section aria-labelledby="legal-links-heading">
              <h2 id="legal-links-heading">{t('theme.legalLinks')}</h2>
              <JsonView value={theme.legal_links} />
            </section>
          )}
          <OtherFields fields={unknownFields(theme, KNOWN)} />
          <Permitted operation="deleteTheme" tenantId={tenantId}>
            <DeleteSection
              id="theme-delete"
              heading={t('theme.deleteHeading')}
              text={t('theme.deleteText')}
              question={t('theme.deleteQuestion', { name: theme.name || theme.id })}
              button={t('theme.delete')}
              busy={t('theme.deleting')}
              onDelete={async () => {
                await api.deleteTheme(tenantId, theme.id);
                setDeleted(true);
              }}
            />
          </Permitted>
        </>
      )}
    </>
  );
}
