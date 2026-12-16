import { useEffect, useState, type FormEvent } from 'react';
import { AdminApiError, toApiError } from '../api/client';
import { mapProblem } from './problem';

interface CreateFormOptions<V, R> {
  initial: V;
  /** The field ids in the order of the form. A form whose fields change gives a function of the values. */
  fields: readonly (keyof V & string)[] | ((values: V) => readonly (keyof V & string)[]);
  validate: (values: V) => Partial<Record<keyof V & string, string>>;
  /** Map JSON Pointer paths (without the first slash) to field ids. A form whose fields change gives a function of the values. */
  pointers: Record<string, keyof V & string> | ((values: V) => Record<string, keyof V & string>);
  submit: (values: V, idempotencyKey: string) => Promise<R>;
  /** Map a problem code without pointers, for example "identifier_taken", to a field and a text. */
  problemFields?: Record<string, { field: keyof V & string; text: string }>;
  /** The text of a field error code of the API, by field id and code, in place of the general text of the code. */
  fieldTexts?: Partial<Record<keyof V & string, Partial<Record<string, string>>>>;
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
  const { initial, fields, validate, pointers, submit, problemFields, fieldTexts } = options;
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

  const fieldsOf = (current: V) => (typeof fields === 'function' ? fields(current) : fields);
  const pointersOf = (current: V) => (typeof pointers === 'function' ? pointers(current) : pointers);
  const firstInvalid = (found: Partial<Record<string, string>>) => fieldsOf(values).find((f) => found[f]);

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
        const { fields: mapped, unmatched: rest } = mapProblem(error, pointersOf(values), problemFields, fieldTexts);
        setErrors(mapped);
        setUnmatched(rest);
        setApiError(error);
        // Move the focus to the first field with an error, else to the problem.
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
    setFocusId(fieldsOf(initial)[0] ?? null);
  }

  const set =
    <K extends keyof V>(name: K) =>
    (value: V[K]) =>
      setValues((current) => ({ ...current, [name]: value }));

  return { values, set, errors, apiError, unmatched, busy, result, onSubmit, reset };
}
