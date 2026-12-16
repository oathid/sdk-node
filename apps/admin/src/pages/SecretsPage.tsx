import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { PAGE_SIZE, toApiError, type AdminApiError } from '../api/client';
import { usePagedList, type PagedList } from '../api/hooks';
import { modulesApi } from '../api/modules';
import type { TenantSecret } from '../api/types';
import { PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { Confirm } from '../components/Confirm';
import { PagedTable, type Column } from '../components/DataTable';
import { TextField } from '../components/fields';
import { FormError } from '../components/FormError';
import { Permitted, RouteLink, usePermissions } from '../components/Permitted';
import { mapProblem } from '../components/problem';
import { formatNumber } from '../format';
import { t } from '../i18n';

// The secrets of a tenant (oathid/sdk-node#79). A module configuration refers to a secret by
// its name. The value is write only: the page sends it in the PUT, then removes it from the
// form. No response and no part of the page shows a value. The page shows only "Set" and the time.

/** The pattern of a secret name (admin.yaml). */
export const SECRET_NAME = /^[a-z][a-z0-9_.-]{0,62}$/;

/** The maximum size of a secret value: 8 KiB in UTF-8. */
export const MAX_SECRET_BYTES = 8192;

export interface SecretValues {
  name: string;
  value: string;
}

type SecretField = keyof SecretValues;

const SECRET_FIELDS: readonly SecretField[] = ['name', 'value'];
const SECRET_POINTERS: Record<string, SecretField> = { name: 'name', value: 'value' };

export function validateSecret(values: SecretValues): Partial<Record<SecretField, string>> {
  const errors: Partial<Record<SecretField, string>> = {};
  const name = values.name.trim();
  if (name === '') errors.name = t('secrets.error.nameMissing');
  else if (!SECRET_NAME.test(name)) errors.name = t('secrets.error.name');
  if (values.value === '') errors.value = t('secrets.error.valueMissing');
  else if (new TextEncoder().encode(values.value).length > MAX_SECRET_BYTES) {
    errors.value = t('secrets.error.valueTooLong', { max: formatNumber(MAX_SECRET_BYTES / 1024) });
  }
  return errors;
}

/** The ID of the button that sets a new value of a secret. */
const changeButtonId = (name: string) => `secret-change-${name}`;
/** The ID of the delete button of a secret. */
const deleteButtonId = (name: string) => `secret-delete-${name}`;

/**
 * The list of the server, with the changes of this page: the secrets that the page set, and
 * without the secrets that the page deleted. A new secret goes to the end of the list.
 */
function withChanges(list: PagedList<TenantSecret>, set: TenantSecret[], deleted: ReadonlySet<string>): PagedList<TenantSecret> {
  const items = list.items.map((item) => set.find((s) => s.name === item.name) ?? item);
  for (const secret of set) if (!items.some((item) => item.name === secret.name)) items.push(secret);
  return { ...list, items: items.filter((item) => !deleted.has(item.name)) };
}

/** The form that sets the value of a secret. The value field writes only: the page never fills it. */
function SecretForm({ tenantId, name, onNameChange, onSet, valueRef }: {
  tenantId: string;
  name: string;
  onNameChange: (name: string) => void;
  onSet: (secret: TenantSecret) => void;
  valueRef: RefObject<HTMLInputElement | null>;
}) {
  const [value, setValue] = useState('');
  const [errors, setErrors] = useState<Partial<Record<SecretField, string>>>({});
  const [apiError, setApiError] = useState<AdminApiError | null>(null);
  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);

  useEffect(() => {
    if (focusId) {
      document.getElementById(focusId)?.focus();
      setFocusId(null);
    }
  }, [focusId]);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (busy) return;
    setApiError(null);
    setUnmatched([]);
    setStatus('');
    const values = { name: name.trim(), value };
    const local = validateSecret(values);
    setErrors(local);
    const first = SECRET_FIELDS.find((field) => local[field]);
    if (first) {
      setFocusId(`secret-${first}`);
      return;
    }
    setBusy(true);
    modulesApi.putSecret(tenantId, values.name, { value: values.value }).then(
      (secret) => {
        setBusy(false);
        // The value goes out of the memory of the page.
        setValue('');
        onNameChange('');
        const saved: TenantSecret =
          secret && typeof secret.name === 'string' ? secret : { name: values.name, created_at: '', updated_at: new Date().toISOString() };
        setStatus(t('secrets.set', { name: saved.name }));
        onSet(saved);
      },
      (err: unknown) => {
        setBusy(false);
        const error = toApiError(err);
        const { fields, unmatched: rest } = mapProblem(error, SECRET_POINTERS);
        setErrors(fields);
        setUnmatched(rest);
        setApiError(error);
        const field = SECRET_FIELDS.find((f) => fields[f]);
        setFocusId(field ? `secret-${field}` : 'form-error');
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate className="form" aria-labelledby="secret-form-heading">
      <h2 id="secret-form-heading">{t('secrets.formHeading')}</h2>
      <p className="hint">{t('secrets.formText')}</p>
      <TextField
        id="secret-name"
        label={t('secrets.name')}
        value={name}
        onChange={(next) => {
          setStatus('');
          onNameChange(next);
        }}
        required
        hint={t('secrets.nameHint')}
        error={errors.name}
        autoComplete="off"
        spellCheck={false}
      />
      <TextField
        id="secret-value"
        label={t('secrets.value')}
        type="password"
        value={value}
        onChange={(next) => {
          setStatus('');
          setValue(next);
        }}
        required
        hint={t('secrets.valueHint')}
        error={errors.value}
        autoComplete="new-password"
        spellCheck={false}
        inputRef={valueRef}
      />
      <FormError error={apiError} unmatched={unmatched} title={t('secrets.notSet')} />
      <div className="form-actions">
        <button type="submit" className="button button-primary" aria-disabled={busy || undefined}>
          {busy ? t('secrets.setting') : t('secrets.submit')}
        </button>
        <p role="status" className="status">
          {status}
        </p>
      </div>
    </form>
  );
}

export function SecretsPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('secrets.title'));
  const { can } = usePermissions();
  const list = usePagedList<TenantSecret>(
    (cursor, signal) => modulesApi.listSecrets(tenantId, { limit: PAGE_SIZE, cursor }, signal),
    [tenantId],
  );
  // The changes of this page. The list keeps the pages that it loaded, and shows these changes.
  const [set, setSet] = useState<TenantSecret[]>([]);
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(new Set());
  const [name, setName] = useState('');
  const [target, setTarget] = useState<TenantSecret | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AdminApiError | null>(null);
  const [message, setMessage] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);
  const valueRef = useRef<HTMLInputElement>(null);

  // Move the focus after React shows the new state.
  useEffect(() => {
    if (!focusId) return;
    if (focusId === 'message') messageRef.current?.focus();
    else if (focusId === 'secret-value') valueRef.current?.focus();
    else document.getElementById(focusId)?.focus();
    setFocusId(null);
  }, [focusId]);

  function onSet(secret: TenantSecret): void {
    setSet((current) => [...current.filter((s) => s.name !== secret.name), secret]);
    setDeleted((current) => {
      if (!current.has(secret.name)) return current;
      const next = new Set(current);
      next.delete(secret.name);
      return next;
    });
    setMessage('');
  }

  /** Put the name of a secret in the form, and move the focus to the value field. */
  function change(secret: TenantSecret): void {
    setName(secret.name);
    setMessage('');
    setFocusId('secret-value');
  }

  function ask(secret: TenantSecret): void {
    if (busy) return;
    setMessage('');
    setError(null);
    setTarget(secret);
  }

  function cancel(): void {
    if (!target) return;
    const id = deleteButtonId(target.name);
    setTarget(null);
    setError(null);
    setFocusId(id);
  }

  function remove(): void {
    if (!target || busy) return;
    const secret = target;
    setBusy(true);
    setError(null);
    modulesApi.deleteSecret(tenantId, secret.name).then(
      () => {
        setBusy(false);
        setTarget(null);
        setDeleted((current) => new Set(current).add(secret.name));
        setSet((current) => current.filter((s) => s.name !== secret.name));
        setMessage(t('secrets.deleted', { name: secret.name }));
        setFocusId('message');
      },
      (err: unknown) => {
        setBusy(false);
        setError(toApiError(err));
      },
    );
  }

  const columns: Column<TenantSecret>[] = [
    { header: t('col.name'), cell: (secret) => <code>{secret.name}</code> },
    // The page never has the value. It shows only that the secret has a value.
    { header: t('col.value'), cell: () => t('secrets.valueSet') },
    { header: t('col.lastChange'), cell: (secret) => <Time value={secret.updated_at} /> },
    { header: t('col.created'), cell: (secret) => <Time value={secret.created_at} /> },
  ];
  const canPut = can('putSecret', tenantId);
  const canDelete = can('deleteSecret', tenantId);
  if (canPut || canDelete) {
    columns.push({
      header: t('col.actions'),
      cell: (secret) => (
        <span className="row-actions">
          {canPut && (
            <button
              type="button"
              id={changeButtonId(secret.name)}
              className="button button-secondary button-small"
              aria-label={t('secrets.changeLabel', { name: secret.name })}
              onClick={() => change(secret)}
            >
              {t('secrets.change')}
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              id={deleteButtonId(secret.name)}
              className="button button-secondary button-small"
              aria-label={t('secrets.deleteLabel', { name: secret.name })}
              onClick={() => ask(secret)}
            >
              {t('secrets.delete')}
            </button>
          )}
        </span>
      ),
    });
  }
  // A 409 response: a module configuration names the secret.
  const inUse = error?.status === 409;

  return (
    <>
      <PageHeading>{t('secrets.title')}</PageHeading>
      <p className="lead">{t('secrets.lead')}</p>
      <p role="status" tabIndex={-1} ref={messageRef} className={message ? 'notice' : 'status'}>
        {message}
      </p>
      {target && (
        <Confirm
          key={target.name}
          id="secret-delete-confirm"
          title={t('secrets.confirmTitle')}
          confirmLabel={t('secrets.confirm')}
          busyLabel={t('secrets.deleting')}
          busy={busy}
          error={error}
          errorHeading={t('secrets.deleteError')}
          onConfirm={remove}
          onCancel={cancel}
        >
          <Properties items={[[t('col.name'), <code key="name">{target.name}</code>]]} />
          <p>{t('secrets.effect')}</p>
          {inUse && (
            <p>
              {t('secrets.inUse')} <RouteLink to={{ name: 'modules', tenantId }}>{t('secrets.openModules')}</RouteLink>
            </p>
          )}
        </Confirm>
      )}
      <PagedTable
        list={withChanges(list, set, deleted)}
        caption={t('secrets.caption')}
        columns={columns}
        rowKey={(secret) => secret.name}
        texts="secrets"
        scrollable
      />
      <Permitted operation="putSecret" tenantId={tenantId}>
        <SecretForm tenantId={tenantId} name={name} onNameChange={setName} onSet={onSet} valueRef={valueRef} />
      </Permitted>
    </>
  );
}
