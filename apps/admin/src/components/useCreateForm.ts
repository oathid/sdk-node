import { useEffect, useState, type FormEvent } from 'react';
import { AdminApiError, toApiError } from '../api/client';
import { t } from '../i18n';
import { fieldErrorText, fieldOfPointer } from './fields';

interface CreateFormOptions<V, R> {
  initial: V;
  /** The field ids in the order of the form. */
  fields: readonly (keyof V & string)[];
  validate: (values: V) => Partial<Record<keyof V & string, string>>;
  /** Map JSON Pointer paths (without the first slash) to field ids. */
  pointers: Record<string, keyof V & string>;
  submit: (values: V, idempotencyKey: string) => Promise<R>;
  /** Map a problem code without pointers, for example "identifier_taken", to a field and a text. */
  problemFields?: Record<string, { field: keyof V & string; text: string }>;
}

export interface CreateForm<V, R> {
  values: V;
  set: <K extends keyof V>(name: K) => (value: V[K]) => void;
  errors: Partial<Record<keyof V & string, string>>;
  apiError: AdminApiError | null;
  unmatched: string[];
  busy: boolean;
  result: R | null;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  reset: () => void;
}

/** The state of a create form: values, errors, the submit and the result. */
export function useCreateForm<V, R>(options: CreateFormOptions<V, R>): CreateForm<V, R> {
  const { initial, fields, validate, pointers, submit, problemFields } = options;
  const [values, setValues] = useState<V>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof V & string, string>>>({});
  const [apiError, setApiError] = useState<AdminApiError | null>(null);
  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<R | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  // Move the focus after React shows the new state.
  useEffect(() => {
    if (focusId) {
      document.getElementById(focusId)?.focus();
      setFocusId(null);
    }
  }, [focusId]);

  const firstInvalid = (found: Partial<Record<string, string>>) => fields.find((f) => found[f]);

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (busy) return;
    setApiError(null);
    setUnmatched([]);
    const local = validate(values);
    const first = firstInvalid(local);
    setErrors(local);
    if (first) {
      setFocusId(first);
      return;
    }
    setBusy(true);
    // One idempotency key for each submit attempt.
    const idempotencyKey = crypto.randomUUID();
    submit(values, idempotencyKey).then(
      (created) => {
        setBusy(false);
        setResult(created);
        setFocusId('created-heading');
      },
      (err: unknown) => {
        setBusy(false);
        const error = toApiError(err);
        const mapped: Partial<Record<string, string>> = {};
        const rest: string[] = [];
        for (const fieldError of error.fieldErrors) {
          const field = fieldOfPointer(fieldError.pointer, pointers);
          const text = fieldErrorText(fieldError.code, typeof fieldError.detail === 'string' ? fieldError.detail : undefined);
          if (field && !mapped[field]) mapped[field] = text;
          else if (!field) rest.push(t('form.unmatched', { pointer: fieldError.pointer || '/', text }));
        }
        const byCode = error.code ? problemFields?.[error.code] : undefined;
        if (byCode && !mapped[byCode.field]) mapped[byCode.field] = byCode.text;
        setErrors(mapped as Partial<Record<keyof V & string, string>>);
        setUnmatched(rest);
        setApiError(error);
        setFocusId(firstInvalid(mapped) ?? 'form-error');
      },
    );
  }

  function reset(): void {
    setValues(initial);
    setErrors({});
    setApiError(null);
    setUnmatched([]);
    setResult(null);
    setFocusId(fields[0] ?? null);
  }

  const set =
    <K extends keyof V>(name: K) =>
    (value: V[K]) =>
      setValues((current) => ({ ...current, [name]: value }));

  return { values, set, errors, apiError, unmatched, busy, result, onSubmit, reset };
}
