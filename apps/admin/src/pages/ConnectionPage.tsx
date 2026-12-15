import { useState } from 'react';
import type { Tagged } from '../api/client';
import { connectionsApi } from '../api/connections';
import { useTaggedResource, type TaggedResource } from '../api/hooks';
import type { Connection } from '../api/types';
import { Data, ErrorAlert, Loading, OtherFields, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { ConnectionFields, connectionTypeLabel } from '../components/ConnectionFields';
import { ConnectionUrls } from '../components/ConnectionUrls';
import { DeletedPanel, DeleteSection, SaveActions } from '../components/editing';
import { Permitted } from '../components/Permitted';
import { ReadOnlyValues } from '../components/ReadOnlyValues';
import { useEditForm } from '../components/useEditForm';
import {
  connectionPatch,
  connectionPointers,
  connectionProblemFields,
  connectionToValues,
  isPreset,
  presetLabel,
  validateConnection,
  visibleFields,
  type ConnectionValues,
} from '../connection-form';
import { unknownFields } from '../format';
import { t } from '../i18n';
import { routeHref } from '../router';

/**
 * The members that the page shows. `client_secret` and `private_key` are in the list, thus the
 * page never shows them, also if a server sends them by mistake.
 */
const KNOWN = [
  'id',
  'type',
  'preset',
  'name',
  'enabled',
  'button',
  'domains',
  'trust_email_verified',
  'client_id',
  'client_secret',
  'client_secret_set',
  'issuer',
  'authorization_endpoint',
  'token_endpoint',
  'userinfo_endpoint',
  'scopes',
  'mapping',
  'saml',
  'apple',
  'callback_url',
  'saml_metadata_url',
  'private_key',
  'created_at',
  'updated_at',
] as const;

/** A copy of the connection without the write-only members, also if a server sends them by mistake. */
function withoutSecrets(connection: Connection): Record<string, unknown> {
  const { client_secret: _secret, private_key: _key, ...rest } = connection;
  if (rest.apple && typeof rest.apple === 'object') {
    const { private_key: _appleKey, ...apple } = rest.apple;
    return { ...rest, apple };
  }
  return rest;
}

function secretState(set: unknown): string {
  return set === true ? t('connection.secretSet') : t('connection.secretNotSet');
}

function ConnectionEditor({
  tenantId,
  resource,
  initial,
}: {
  tenantId: string;
  resource: TaggedResource<Connection>;
  initial: Tagged<Connection>;
}) {
  const form = useEditForm<ConnectionValues, Connection>({
    initial,
    toValues: connectionToValues,
    fields: (values) => visibleFields(values, 'update'),
    validate: (values) => validateConnection(values, 'update'),
    pointers: (values) => connectionPointers(visibleFields(values, 'update')),
    problemFields: connectionProblemFields(),
    submit: (values, base) => connectionsApi.updateConnection(tenantId, base.data.id, connectionPatch(base.data, values), base.etag),
    reload: resource.reload,
    onVersion: resource.replace,
  });
  const base = form.base.data;
  return (
    <form onSubmit={form.onSubmit} noValidate className="form form-wide" aria-labelledby="connection-edit-heading">
      <h2 id="connection-edit-heading">{t('connection.edit')}</h2>
      <ConnectionFields
        values={form.values}
        set={form.set}
        errors={form.errors}
        mode="update"
        stored={{ clientSecretSet: base.client_secret_set === true, privateKeySet: base.apple?.private_key_set === true }}
      />
      <SaveActions form={form} label={t('edit.save')} />
    </form>
  );
}

export function ConnectionPage({ tenantId, connectionId }: { tenantId: string; connectionId: string }) {
  const resource = useTaggedResource((signal) => connectionsApi.getConnection(tenantId, connectionId, signal), [tenantId, connectionId]);
  const [deleted, setDeleted] = useState(false);
  const { state } = resource;
  const connection = state.status === 'ok' ? state.data.data : null;
  const name = connection ? connection.name || connection.id : null;
  usePageTitle(name ? t('connection.pageTitle', { name }) : t('connection.title'));

  return (
    <>
      <PageHeading>{name ? <Data>{name}</Data> : t('connection.title')}</PageHeading>
      {state.status === 'loading' && <Loading>{t('connection.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('connection.error')} />}
      {deleted && (
        <DeletedPanel
          text={t('connection.deleted')}
          link={t('connection.backToList')}
          href={routeHref({ name: 'connections', tenantId })}
        />
      )}
      {state.status === 'ok' && connection && !deleted && (
        <>
          <Properties
            items={[
              [t('col.id'), <code key="id">{connection.id}</code>],
              [t('col.provider'), isPreset(connection.preset) ? presetLabel(connection.preset) : presetLabel('')],
              [t('col.protocol'), connectionTypeLabel(connection.type)],
              ...(connection.type === 'saml' ? [] : [[t('connection.clientSecret'), secretState(connection.client_secret_set)] as [string, string]]),
              ...(connection.preset === 'apple' ? [[t('connection.privateKey'), secretState(connection.apple?.private_key_set)] as [string, string]] : []),
              [t('col.created'), <Time key="created" value={connection.created_at} />],
              [t('col.updated'), <Time key="updated" value={connection.updated_at} />],
            ]}
          />
          <ConnectionUrls connection={connection} />
          {/* The editor uses the first version. Then it keeps the versions of its saves and reloads. */}
          <Permitted
            operation="updateConnection"
            tenantId={tenantId}
            fallback={<ReadOnlyValues id="connection-values" value={withoutSecrets(connection)} />}
          >
            <ConnectionEditor tenantId={tenantId} resource={resource} initial={state.data} />
          </Permitted>
          <OtherFields fields={unknownFields(connection, KNOWN)} />
          <Permitted operation="deleteConnection" tenantId={tenantId}>
            <DeleteSection
              id="connection-delete"
              heading={t('connection.deleteHeading')}
              text={t('connection.deleteText')}
              question={t('connection.deleteQuestion', { name: connection.name || connection.id })}
              button={t('connection.delete')}
              busy={t('connection.deleting')}
              onDelete={async () => {
                await connectionsApi.deleteConnection(tenantId, connection.id);
                setDeleted(true);
              }}
            />
          </Permitted>
        </>
      )}
    </>
  );
}
