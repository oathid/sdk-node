import { useEffect, useState, type FormEvent } from 'react';
import { AdminApiError, isConflict, isVersionMissing, toApiError, type Tagged } from '../api/client';
import { t } from '../i18n';
import { mapProblem } from './problem';

interface EditFormOptions<V, T> {
  /** The version of the resource that the form edits first. */
  initial: Tagged<T>;
  /** Make the form values of a version of the resource. */
  toValues: (data: T) => V;
  /** The field ids in the order of the form. A form whose fields change gives a function of the values. */
  fields: readonly (keyof V & string)[] | ((values: V) => readonly (keyof V & string)[]);
  validate: (values: V) => Partial<Record<keyof V & string, string>>;
  /** Map JSON Pointer paths (without the first slash) to field ids. A form whose fields change gives a function of the values. */
  pointers: Record<string, keyof V & string> | ((values: V) => Record<string, keyof V & string>);
  /** Map a problem code without pointers, for example "conflict", to a field and a text. */
  problemFields?: Partial<Record<string, { field: keyof V & string; text: string }>>;
  /** Send the update. `base` is the version that the form edits, with its ETag for If-Match. */
  submit: (values: V, base: Tagged<T>) => Promise<Tagged<T>>;
  /** Load the current version of the resource, after a 412 response. */
  reload: () => Promise<Tagged<T>>;
  /** Tell the page about a new version, after a save or a reload. */
  onVersion: (next: Tagged<T>) => void;
}

export interface EditForm<V, T> {
  values: V;
  set: <K extends keyof V>(name: K) => (value: V[K]) => void;
  /** Replace some values, for example the sequence of a list. */
  update: (change: (values: V) => V) => void;
  /** The version that the form edits. */
  base: Tagged<T>;
  errors: Partial<Record<keyof V & string, string>>;
  apiError: AdminApiError | null;
  unmatched: string[];
  busy: boolean;
  /**
   * The problem of the version, or null:
   * - "changed": a 412 response. A different person changed the resource after the read.
   * - "unknown": the read gave no ETag, or the update got a 428 response.
   */
  conflict: 'changed' | 'unknown' | null;
  reloading: boolean;
  reloadError: AdminApiError | null;
  /** The text of the status region, for example "The changes are saved." */
  status: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** Load the current version, and replace the values of the form with it. */
  reloadCurrent: () => void;
}

/** The id of the alert of a 412 or 428 response. It gets the focus. */
export const CONFLICT_ALERT_ID = 'conflict-alert';

/**
 * The state of an edit form of a configuration resource. Each update sends the ETag of the
 * version that the form edits (If-Match). A 412 response keeps the values of the form and
 * shows an alert with a reload action. The reload replaces the values with the current version.
 */
export function useEditForm<V, T>(options: EditFormOptions<V, T>): EditForm<V, T> {
  const { initial, toValues, fields, validate, pointers, problemFields, submit, reload, onVersion } = options;
  const [base, setBase] = useState<Tagged<T>>(initial);
  const [values, setValues] = useState<V>(() => toValues(initial.data));
  const [errors, setErrors] = useState<Partial<Record<keyof V & string, string>>>({});
  const [apiError, setApiError] = useState<AdminApiError | null>(null);
  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState<EditForm<V, T>['conflict']>(null);
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState<AdminApiError | null>(null);
  const [status, setStatus] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);

  // Move the focus after React shows the new state.
  useEffect(() => {
    if (focusId) {
      document.getElementById(focusId)?.focus();
      setFocusId(null);
    }
  }, [focusId]);

  const fieldsOf = (current: V) => (typeof fields === 'function' ? fields(current) : fields);
  const pointersOf = (current: V) => (typeof pointers === 'function' ? pointers(current) : pointers);
  const firstInvalid = (found: Partial<Record<string, string>>) => fieldsOf(values).find((f) => found[f]);

  function clearProblems(): void {
    setErrors({});
    setApiError(null);
    setUnmatched([]);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (busy || reloading) return;
    setApiError(null);
    setUnmatched([]);
    setStatus('');
    const local = validate(values);
    const first = firstInvalid(local);
    setErrors(local);
    if (first) {
      setFocusId(first);
      return;
    }
    if (!base.etag) {
      // Without the ETag of the read, the update cannot send If-Match. The server refuses it with 428.
      clearProblems();
      setConflict('unknown');
      setReloadError(null);
      setFocusId(CONFLICT_ALERT_ID);
      return;
    }
    setBusy(true);
    submit(values, base).then(
      (next) => {
        setBusy(false);
        setBase(next);
        setValues(toValues(next.data));
        setConflict(null);
        setReloadError(null);
        setStatus(t('edit.saved'));
        onVersion(next);
      },
      (err: unknown) => {
        setBusy(false);
        const error = toApiError(err);
        if (isConflict(error) || isVersionMissing(error)) {
          // Keep the values. The alert tells the person that the reload replaces them.
          clearProblems();
          setConflict(isConflict(error) ? 'changed' : 'unknown');
          setReloadError(null);
          setFocusId(CONFLICT_ALERT_ID);
          return;
        }
        const { fields: mapped, unmatched: rest } = mapProblem(error, pointersOf(values), problemFields);
        setErrors(mapped);
        setUnmatched(rest);
        setApiError(error);
        setFocusId(firstInvalid(mapped) ?? 'form-error');
      },
    );
  }

  function reloadCurrent(): void {
    if (reloading) return;
    setReloading(true);
    setReloadError(null);
    reload().then(
      (next) => {
        setReloading(false);
        setBase(next);
        setValues(toValues(next.data));
        clearProblems();
        setConflict(null);
        setStatus(t('edit.reloaded'));
        onVersion(next);
        setFocusId(fieldsOf(toValues(next.data))[0] ?? null);
      },
      (err: unknown) => {
        setReloading(false);
        setReloadError(toApiError(err));
      },
    );
  }

  const set =
    <K extends keyof V>(name: K) =>
    (value: V[K]) => {
      setStatus('');
      setValues((current) => ({ ...current, [name]: value }));
    };

  const update = (change: (values: V) => V) => {
    setStatus('');
    setValues(change);
  };

  return {
    values,
    set,
    update,
    base,
    errors,
    apiError,
    unmatched,
    busy,
    conflict,
    reloading,
    reloadError,
    status,
    onSubmit,
    reloadCurrent,
  };
}
