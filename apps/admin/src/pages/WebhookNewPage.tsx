import { useState } from 'react';
import { api } from '../api/client';
import type { WebhookWithSecret } from '../api/types';
import { Data, PageHeading, Properties, usePageTitle } from '../components/common';
import { FormError } from '../components/FormError';
import { useCreateForm } from '../components/useCreateForm';
import {
  EMPTY_WEBHOOK_VALUES,
  validateWebhook,
  WEBHOOK_FIELDS,
  WEBHOOK_POINTERS,
  WebhookFields,
  webhookRequest,
  type WebhookValues,
} from '../components/WebhookFields';
import { RouteLink } from '../components/Permitted';
import { t } from '../i18n';

/** The signing secret of a new webhook. The Admin API shows it one time only. */
function WebhookSecret({ secret }: { secret: string }) {
  const [copied, setCopied] = useState('');
  function copy(): void {
    navigator.clipboard.writeText(secret).then(
      () => setCopied(t('webhookNew.secretCopied')),
      () => setCopied(t('webhookNew.secretNotCopied')),
    );
  }
  return (
    <div className="secret">
      <p>
        <strong>{t('webhookNew.secretCopyNow')}</strong>
        {t('webhookNew.secretOnce')}
      </p>
      <p className="secret-value">
        <code id="webhook-secret">{secret}</code>
      </p>
      <div className="form-actions">
        <button type="button" className="button button-secondary" onClick={copy}>
          {t('webhookNew.secretCopy')}
        </button>
        <p role="status" className="status">
          {copied}
        </p>
      </div>
    </div>
  );
}

export function WebhookNewPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('webhookNew.title'));
  const form = useCreateForm<WebhookValues, WebhookWithSecret>({
    initial: EMPTY_WEBHOOK_VALUES,
    fields: WEBHOOK_FIELDS,
    validate: validateWebhook,
    pointers: WEBHOOK_POINTERS,
    submit: (values, key) => {
      // Send the description only when it has a value.
      const { description, ...body } = webhookRequest(values);
      return api.createWebhook(tenantId, description ? { ...body, description } : body, key);
    },
  });
  const created = form.result;

  return (
    <>
      <PageHeading>{t('webhookNew.title')}</PageHeading>
      {created ? (
        <section aria-labelledby="created-heading" className="panel panel-success">
          <h2 id="created-heading" tabIndex={-1}>
            {t('webhookNew.created')}
          </h2>
          <Properties
            items={[
              [t('col.id'), <code key="id">{created.id}</code>],
              [t('col.url'), <Data key="url" className="break">{created.url || '—'}</Data>],
            ]}
          />
          {typeof created.secret === 'string' && created.secret && <WebhookSecret secret={created.secret} />}
          <div className="form-actions">
            <RouteLink className="button button-primary" to={{ name: 'webhook', tenantId, webhookId: created.id }}>
              {t('webhookNew.open')}
            </RouteLink>
            <button type="button" className="button button-secondary" onClick={form.reset}>
              {t('webhookNew.another')}
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="webhook-form-heading">
          <h2 id="webhook-form-heading" className="visually-hidden">
            {t('webhookNew.formHeading')}
          </h2>
          <p className="lead">{t('webhookNew.lead')}</p>
          <WebhookFields values={form.values} set={form.set} errors={form.errors} />
          <FormError error={form.apiError} unmatched={form.unmatched} />
          <div className="form-actions">
            <button type="submit" className="button button-primary" disabled={form.busy}>
              {form.busy ? t('webhookNew.busy') : t('webhookNew.submit')}
            </button>
            <RouteLink className="button button-secondary" to={{ name: 'webhooks', tenantId }}>
              {t('common.cancel')}
            </RouteLink>
          </div>
        </form>
      )}
    </>
  );
}
