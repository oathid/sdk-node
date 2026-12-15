import { useEffect, useRef, useState } from 'react';
import { toApiError, type AdminApiError } from '../api/client';
import { useLoad } from '../api/hooks';
import { keysApi } from '../api/keys';
import type { ListResponse, SigningKey } from '../api/types';
import { Data, ErrorAlert, Loading, PageHeading, Time, usePageTitle } from '../components/common';
import { Confirm } from '../components/Confirm';
import { DataTable, type Column } from '../components/DataTable';
import { Permitted } from '../components/Permitted';
import { t } from '../i18n';
import { keyStateLabel, sortSigningKeys } from '../keys';

const columns = (): Column<SigningKey>[] => [
  { header: t('col.keyId'), cell: (k) => <code>{k.kid}</code> },
  { header: t('col.algorithm'), cell: (k) => <Data>{k.alg}</Data> },
  { header: t('col.state'), cell: (k) => keyStateLabel(k.state) },
  { header: t('col.created'), cell: (k) => <Time value={k.created_at} /> },
  { header: t('col.activated'), cell: (k) => <Time value={k.activated_at} /> },
];

function keysOf(page: ListResponse<SigningKey> | undefined): SigningKey[] {
  return Array.isArray(page?.data) ? page.data : [];
}

export function SigningKeysPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('keys.title'));
  const state = useLoad((signal) => keysApi.listSigningKeys(tenantId, signal), [tenantId]);
  // The rotate response has the keys after the rotation. They replace the loaded keys.
  const [rotated, setRotated] = useState<SigningKey[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AdminApiError | null>(null);
  const [message, setMessage] = useState('');
  const [focusRotate, setFocusRotate] = useState(false);
  const rotateRef = useRef<HTMLButtonElement>(null);

  // Move the focus back to the "Rotate keys" button after React shows it again.
  useEffect(() => {
    if (focusRotate) {
      rotateRef.current?.focus();
      setFocusRotate(false);
    }
  }, [focusRotate]);

  const keys = rotated ?? (state.status === 'ok' ? keysOf(state.data) : null);

  function open(): void {
    setMessage('');
    setError(null);
    setConfirming(true);
  }

  function cancel(): void {
    setConfirming(false);
    setError(null);
    setFocusRotate(true);
  }

  function rotate(): void {
    if (busy) return;
    setBusy(true);
    setError(null);
    // One idempotency key for each attempt. An error of randomUUID also goes to the error handler.
    Promise.resolve()
      .then(() => keysApi.rotateSigningKeys(tenantId, crypto.randomUUID()))
      .then(
        (page) => {
          setBusy(false);
          setRotated(keysOf(page));
          setConfirming(false);
          setMessage(t('keys.rotated'));
          setFocusRotate(true);
        },
        (err: unknown) => {
          setBusy(false);
          setError(toApiError(err));
        },
      );
  }

  return (
    <>
      <PageHeading>{t('keys.title')}</PageHeading>
      <p className="lead">{t('keys.lead')}</p>
      {state.status === 'loading' && <Loading>{t('keys.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('keys.error')} />}
      {keys && (
        <>
          <p role="status" className={message ? 'notice' : 'status'}>
            {message}
          </p>
          {keys.length === 0 ? (
            <p className="empty">{t('keys.empty')}</p>
          ) : (
            <DataTable caption={t('keys.caption')} columns={columns()} items={sortSigningKeys(keys)} rowKey={(k) => k.kid} scrollable />
          )}
          <Permitted operation="rotateKeys" tenantId={tenantId}>
            <section aria-labelledby="rotate-heading">
              <h2 id="rotate-heading">{t('keys.rotateHeading')}</h2>
              {confirming ? (
                <Confirm
                  id="rotate-confirm"
                  title={t('keys.confirmTitle')}
                  confirmLabel={t('keys.confirm')}
                  busyLabel={t('keys.busy')}
                  busy={busy}
                  error={error}
                  errorHeading={t('keys.rotateError')}
                  onConfirm={rotate}
                  onCancel={cancel}
                >
                  <ul>
                    <li>{t('keys.effect.next')}</li>
                    <li>{t('keys.effect.current')}</li>
                    <li>{t('keys.effect.previous')}</li>
                    <li>{t('keys.effect.new')}</li>
                  </ul>
                </Confirm>
              ) : (
                <>
                  <p>{t('keys.rotateIntro')}</p>
                  <button type="button" className="button button-primary" ref={rotateRef} onClick={open}>
                    {t('keys.rotate')}
                  </button>
                </>
              )}
            </section>
          </Permitted>
        </>
      )}
    </>
  );
}
