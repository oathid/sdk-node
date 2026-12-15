import { useState } from 'react';
import { api, toApiError, type AdminApiError, type Tagged } from '../api/client';
import { useTaggedResource, type TaggedResource } from '../api/hooks';
import type { Webhook } from '../api/types';
import { Data, ErrorAlert, Loading, OtherFields, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { DeletedPanel, DeleteSection, SaveActions } from '../components/editing';
import { Permitted, RouteLink } from '../components/Permitted';
import { ReadOnlyValues } from '../components/ReadOnlyValues';
import { useEditForm } from '../components/useEditForm';
import {
  validateWebhook,
  WEBHOOK_FIELDS,
  WEBHOOK_POINTERS,
  WebhookFields,
  webhookPatch,
  webhookToValues,
  type WebhookValues,
} from '../components/WebhookFields';
import { unknownFields } from '../format';
import { t } from '../i18n';
import { routeHref } from '../router';

const KNOWN = ['id', 'url', 'event_types', 'enabled', 'description', 'created_at', 'updated_at'] as const;

function WebhookEditor({ tenantId, resource, initial }: { tenantId: string; resource: TaggedResource<Webhook>; initial: Tagged<Webhook> }) {
  const form = useEditForm<WebhookValues, Webhook>({
    initial,
    toValues: webhookToValues,
    fields: WEBHOOK_FIELDS,
    validate: validateWebhook,
    pointers: WEBHOOK_POINTERS,
    submit: (values, base) => api.updateWebhook(tenantId, base.data.id, webhookPatch(base.data, values), base.etag),
    reload: resource.reload,
    onVersion: resource.replace,
  });
  return (
    <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="webhook-edit-heading">
      <h2 id="webhook-edit-heading">{t('webhook.edit')}</h2>
      <WebhookFields values={form.values} set={form.set} errors={form.errors} />
      <SaveActions form={form} label={t('edit.save')} />
    </form>
  );
}

/** Send the event oathid.webhook.test to this webhook. Each click sends a new request with its own Idempotency-Key. */
function TestEvent({ tenantId, webhookId }: { tenantId: string; webhookId: string }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<AdminApiError | null>(null);
  function send(): void {
    if (busy) return;
    setBusy(true);
    setStatus('');
    setError(null);
    api.testWebhook(tenantId, webhookId, crypto.randomUUID()).then(
      (result) => {
        setBusy(false);
        setStatus(t('webhook.testSent', { id: result?.event_id ?? '—' }));
      },
      (err: unknown) => {
        setBusy(false);
        setError(toApiError(err));
      },
    );
  }
  return (
    <section aria-labelledby="webhook-test-heading">
      <h2 id="webhook-test-heading">{t('webhook.testHeading')}</h2>
      <p>{t('webhook.testText')}</p>
      <div className="form-actions">
        <button type="button" className="button button-secondary" onClick={send} aria-disabled={busy || undefined}>
          {busy ? t('webhook.testSending') : t('webhook.test')}
        </button>
        <p role="status" className="status">
          {status}
        </p>
      </div>
      {error && <ErrorAlert error={error} heading={t('webhook.testFailed')} />}
    </section>
  );
}

export function WebhookPage({ tenantId, webhookId }: { tenantId: string; webhookId: string }) {
  const resource = useTaggedResource((signal) => api.getWebhook(tenantId, webhookId, signal), [tenantId, webhookId]);
  const [deleted, setDeleted] = useState(false);
  const { state } = resource;
  const hook = state.status === 'ok' ? state.data.data : null;
  const name = hook ? hook.url || hook.id : null;
  usePageTitle(name ? t('webhook.pageTitle', { name }) : t('webhook.title'));

  return (
    <>
      <PageHeading>{name ? <Data className="break">{name}</Data> : t('webhook.title')}</PageHeading>
      {state.status === 'loading' && <Loading>{t('webhook.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('webhook.error')} />}
      {deleted && (
        <DeletedPanel text={t('webhook.deleted')} link={t('webhook.backToList')} href={routeHref({ name: 'webhooks', tenantId })} />
      )}
      {state.status === 'ok' && hook && !deleted && (
        <>
          <Properties
            items={[
              [t('col.id'), <code key="id">{hook.id}</code>],
              [t('col.created'), <Time key="created" value={hook.created_at} />],
              [t('col.updated'), <Time key="updated" value={hook.updated_at} />],
            ]}
          />
          {/* The editor uses the first version. Then it keeps the versions of its saves and reloads. */}
          <Permitted operation="updateWebhook" tenantId={tenantId} fallback={<ReadOnlyValues id="webhook-values" value={hook} />}>
            <WebhookEditor tenantId={tenantId} resource={resource} initial={state.data} />
          </Permitted>
          <Permitted operation="testWebhook" tenantId={tenantId}>
            <TestEvent tenantId={tenantId} webhookId={hook.id} />
          </Permitted>
          <OtherFields fields={unknownFields(hook, KNOWN)} />
          <Permitted operation="deleteWebhook" tenantId={tenantId}>
            <DeleteSection
              id="webhook-delete"
              heading={t('webhook.deleteHeading')}
              text={t('webhook.deleteText')}
              question={t('webhook.deleteQuestion', { url: hook.url || hook.id })}
              button={t('webhook.delete')}
              busy={t('webhook.deleting')}
              onDelete={async () => {
                await api.deleteWebhook(tenantId, hook.id);
                setDeleted(true);
              }}
            />
          </Permitted>
        </>
      )}
    </>
  );
}
