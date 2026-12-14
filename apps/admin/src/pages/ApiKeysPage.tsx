import { useEffect, useRef, useState } from 'react';
import { PAGE_SIZE, toApiError, type AdminApiError } from '../api/client';
import { usePagedList } from '../api/hooks';
import { keysApi } from '../api/keys';
import type { ApiKey } from '../api/types';
import { ButtonLink, Data, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { Confirm } from '../components/Confirm';
import { PagedTable, type Column } from '../components/DataTable';
import { usePermissions } from '../components/Permitted';
import { formatTime } from '../format';
import { t } from '../i18n';
import { hasAllTenants, revokeButtonId, roleLabel } from '../keys';


function TenantList({ apiKey }: { apiKey: ApiKey }) {
  if (hasAllTenants(apiKey)) return <>{t('apiKeys.allTenants')}</>;
  return (
    <ul className="plain-list">
      {apiKey.tenant_ids.map((id) => (
        <li key={id}>
          <code>{id}</code>
        </li>
      ))}
    </ul>
  );
}

export function ApiKeysPage() {
  usePageTitle(t('apiKeys.title'));
  const { can } = usePermissions();
  const list = usePagedList<ApiKey>((cursor, signal) => keysApi.listApiKeys({ limit: PAGE_SIZE, cursor }, signal), []);
  // The keys that this page revoked, with the time of the revocation. The list keeps the
  // pages that it loaded, and shows these keys as revoked.
  const [revoked, setRevoked] = useState<Record<string, string>>({});
  const revokedAt = (key: ApiKey) => key.revoked_at ?? revoked[key.id] ?? null;
  const [target, setTarget] = useState<ApiKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AdminApiError | null>(null);
  const [message, setMessage] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);

  // Move the focus after React shows the new state.
  useEffect(() => {
    if (!focusId) return;
    if (focusId === 'message') messageRef.current?.focus();
    else document.getElementById(focusId)?.focus();
    setFocusId(null);
  }, [focusId]);

  function ask(key: ApiKey): void {
    if (busy) return;
    setMessage('');
    setError(null);
    setTarget(key);
  }

  function cancel(): void {
    if (!target) return;
    const id = revokeButtonId(target.id);
    setTarget(null);
    setError(null);
    setFocusId(id);
  }

  function revoke(): void {
    if (!target || busy) return;
    const key = target;
    setBusy(true);
    setError(null);
    keysApi.revokeApiKey(key.id).then(
      () => {
        setBusy(false);
        setTarget(null);
        setMessage(t('apiKeys.revoked', { name: key.name || key.id }));
        setRevoked((current) => ({ ...current, [key.id]: new Date().toISOString() }));
        setFocusId('message');
      },
      (err: unknown) => {
        setBusy(false);
        setError(toApiError(err));
      },
    );
  }

  const columns: Column<ApiKey>[] = [
    { header: t('col.name'), cell: (k) => <Data>{k.name || '—'}</Data> },
    { header: t('col.id'), cell: (k) => <code>{k.id}</code> },
    { header: t('col.role'), cell: (k) => roleLabel(k.role) },
    { header: t('col.tenants'), cell: (k) => <TenantList apiKey={k} /> },
    { header: t('col.created'), cell: (k) => <Time value={k.created_at} /> },
    { header: t('col.lastUsed'), cell: (k) => <Time value={k.last_used_at} /> },
    {
      header: t('col.status'),
      cell: (k) => {
        const time = revokedAt(k);
        return time ? t('apiKeys.revokedAt', { time: formatTime(time) }) : t('apiKeys.active');
      },
    },
  ];
  // The column of the revocation, only if the role can revoke a key.
  if (can('revokeApiKey')) {
    columns.push({
      header: t('col.actions'),
      cell: (k) =>
        revokedAt(k) ? null : (
          <button
            type="button"
            id={revokeButtonId(k.id)}
            className="button button-secondary"
            aria-label={t('apiKeys.revokeLabel', { name: k.name || k.id })}
            onClick={() => ask(k)}
          >
            {t('apiKeys.revoke')}
          </button>
        ),
    });
  }

  return (
    <>
      <div className="page-head">
        <PageHeading>{t('apiKeys.title')}</PageHeading>
        <ButtonLink to={{ name: 'api-key-new' }}>{t('apiKeys.create')}</ButtonLink>
      </div>
      <p className="lead">{t('apiKeys.lead')}</p>
      <p role="status" tabIndex={-1} ref={messageRef} className={message ? 'notice' : 'status'}>
        {message}
      </p>
      {target && (
        <Confirm
          key={target.id}
          id="revoke-confirm"
          title={t('apiKeys.confirmTitle')}
          confirmLabel={t('apiKeys.confirm')}
          busyLabel={t('apiKeys.busy')}
          busy={busy}
          error={error}
          errorHeading={t('apiKeys.revokeError')}
          onConfirm={revoke}
          onCancel={cancel}
        >
          <Properties
            items={[
              [t('col.name'), <Data key="name">{target.name || '—'}</Data>],
              [t('col.id'), <code key="id">{target.id}</code>],
              [t('col.role'), roleLabel(target.role)],
            ]}
          />
          <p>{t('apiKeys.effect')}</p>
        </Confirm>
      )}
      <PagedTable list={list} caption={t('apiKeys.caption')} columns={columns} rowKey={(k) => k.id} texts="apiKeys" scrollable />
    </>
  );
}
