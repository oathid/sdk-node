import type { ReactNode, Ref } from 'react';
import { t } from '../i18n';

interface FieldShellProps {
  id: string;
  label: string;
  required?: boolean | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
}

/** The ids that describe a field: the hint and the error. */
export function describedBy(id: string, hint?: string, error?: string): string | undefined {
  const ids = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

function RequiredMark({ required }: { required?: boolean | undefined }) {
  return required ? <span className="required">{t('field.required')}</span> : null;
}

function FieldShell({ id, label, required, hint, error, children }: FieldShellProps) {
  return (
    <div className={error ? 'field field-invalid' : 'field'}>
      <label htmlFor={id}>
        {label}
        <RequiredMark required={required} />
      </label>
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={`${id}-error`} className="field-error">
          <span className="visually-hidden">{t('field.errorPrefix')}</span>
          {error}
        </p>
      )}
    </div>
  );
}

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'email' | 'password' | 'datetime-local' | 'search';
  required?: boolean;
  hint?: string;
  error?: string | undefined;
  autoComplete?: string;
  spellCheck?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  /** The virtual keyboard, for example "numeric" for a whole number. */
  inputMode?: 'text' | 'numeric' | 'url';
}

export function TextField(props: TextFieldProps) {
  const { id, label, value, onChange, type = 'text', required, hint, error, autoComplete, spellCheck, inputRef, inputMode } = props;
  return (
    <FieldShell id={id} label={label} required={required} hint={hint} error={error}>
      <input
        ref={inputRef}
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        autoComplete={autoComplete}
        spellCheck={spellCheck}
        inputMode={inputMode}
      />
    </FieldShell>
  );
}

interface TextAreaFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  hint?: string;
  error?: string | undefined;
  rows?: number;
}

export function TextAreaField({ id, label, value, onChange, required, hint, error, rows = 4 }: TextAreaFieldProps) {
  return (
    <FieldShell id={id} label={label} required={required} hint={hint} error={error}>
      <textarea
        id={id}
        name={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        spellCheck={false}
      />
    </FieldShell>
  );
}

interface SelectFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  required?: boolean;
  hint?: string;
  error?: string | undefined;
}

export function SelectField({ id, label, value, onChange, options, required, hint, error }: SelectFieldProps) {
  return (
    <FieldShell id={id} label={label} required={required} hint={hint} error={error}>
      <select
        id={id}
        name={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

interface RadioOption {
  value: string;
  label: string;
  /** A short text below the label. The radio button gets it as its description. */
  hint?: string | undefined;
}

interface RadioGroupProps {
  /** The id of the fieldset. It gets the focus when the group has an error. */
  id: string;
  legend: string;
  value: string;
  options: RadioOption[];
  onChange: (value: string) => void;
  hint?: string | undefined;
  error?: string | undefined;
}

/**
 * A group of radio buttons in a fieldset. The arrow keys select a different button, thus a
 * keyboard user changes the value without a list box.
 */
export function RadioGroup({ id, legend, value, options, onChange, hint, error }: RadioGroupProps) {
  return (
    <fieldset
      id={id}
      tabIndex={-1}
      className={error ? 'field-group field-invalid' : 'field-group'}
      aria-describedby={describedBy(id, hint, error)}
    >
      <legend>{legend}</legend>
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      <ul className="plain-list check-list">
        {options.map((option) => {
          const optionId = `${id}-${option.value || 'none'}`;
          const label = <label htmlFor={optionId}>{option.label}</label>;
          return (
            <li key={option.value || 'none'} className="field-checkbox">
              <input
                id={optionId}
                type="radio"
                name={id}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                aria-describedby={option.hint ? `${optionId}-hint` : undefined}
              />
              {option.hint ? (
                <div>
                  {label}
                  <p id={`${optionId}-hint`} className="hint">
                    {option.hint}
                  </p>
                </div>
              ) : (
                label
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p id={`${id}-error`} className="field-error">
          <span className="visually-hidden">{t('field.errorPrefix')}</span>
          {error}
        </p>
      )}
    </fieldset>
  );
}

interface CheckboxFieldProps {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
  error?: string | undefined;
}

export function CheckboxField({ id, label, checked, onChange, hint, error }: CheckboxFieldProps) {
  return (
    <div className={error ? 'field field-checkbox field-invalid' : 'field field-checkbox'}>
      <input
        id={id}
        name={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      />
      <div>
        <label htmlFor={id}>{label}</label>
        {hint && (
          <p id={`${id}-hint`} className="hint">
            {hint}
          </p>
        )}
        {error && (
          <p id={`${id}-error`} className="field-error">
            <span className="visually-hidden">{t('field.errorPrefix')}</span>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

/** Change a validation error code to a short sentence. Use the detail of the API for other codes. */
export function fieldErrorText(code: string, detail?: string): string {
  switch (code) {
    case 'required':
    case 'missing':
      return t('field.error.required');
    case 'conflict':
    case 'duplicate':
    case 'already_exists':
    case 'taken':
    case 'identifier_taken':
      return t('field.error.taken');
    case 'too_long':
      return t('field.error.tooLong');
    case 'too_short':
      return t('field.error.tooShort');
    default:
      return detail ? t('field.error.detail', { detail, code }) : t('field.error.invalid', { code });
  }
}

/**
 * Find the form field of a JSON Pointer, for example "/name" or "/traits/email".
 * The map has pointer paths without the first slash.
 */
export function fieldOfPointer(pointer: string, map: Record<string, string>): string | undefined {
  const parts = pointer
    .split('/')
    .slice(1)
    .map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  for (let n = parts.length; n > 0; n--) {
    const field = map[parts.slice(0, n).join('/')];
    if (field) return field;
  }
  return undefined;
}
