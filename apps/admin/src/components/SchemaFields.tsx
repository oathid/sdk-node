import type { ReactNode } from 'react';
import { t } from '../i18n';
import { constraintHint, type FieldValue, type SchemaField } from '../module-config';
import { describedBy } from './fields';

// The fields of a module configuration (oathid/sdk-node#79). The page makes them from the
// JSON Schema of the module. The title and the description of a schema are English texts of
// the server: the page shows them as they are, with lang="en".

/** An English text of the server, for example the title of a schema. The app does not translate it. */
export function ServerText({ children }: { children: ReactNode }) {
  return (
    <span lang="en" translate="no">
      {children}
    </span>
  );
}

function FieldError({ id, error }: { id: string; error: string | undefined }) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="field-error">
      <span className="visually-hidden">{t('field.errorPrefix')}</span>
      {error}
    </p>
  );
}

/** The label of a member: the title of the schema, else the name of the member. */
function FieldLabel({ field }: { field: SchemaField }) {
  return (
    <>
      {field.title ? (
        <>
          <ServerText>{field.title}</ServerText> <code>{field.name}</code>
        </>
      ) : (
        <code>{field.name}</code>
      )}
      {field.required && <span className="required">{t('field.required')}</span>}
    </>
  );
}

/** The hint of a member: the description of the schema, the hint from its keywords, and more content. */
function FieldHint({ id, field, extra }: { id: string; field: SchemaField; extra?: ReactNode }) {
  const rules = constraintHint(field);
  if (!field.description && !rules && !extra) return null;
  return (
    <p id={`${id}-hint`} className="hint">
      {field.description && <ServerText>{field.description}</ServerText>}
      {field.description && (rules || extra) && ' '}
      {rules}
      {rules && extra && ' '}
      {extra}
    </p>
  );
}

const hasHint = (field: SchemaField, extra?: ReactNode) => Boolean(field.description || constraintHint(field) || extra);

interface SchemaFieldInputProps {
  id: string;
  field: SchemaField;
  value: FieldValue | undefined;
  onChange: (value: FieldValue) => void;
  error: string | undefined;
  /** The names of the tenant secrets, for a member with "x-oathid-secret": true. */
  secretNames: readonly string[];
  /** More content for the hint, for example a link to the secrets page. */
  extraHint?: ReactNode;
}

/** One field of a module configuration: a text input, a number input, a checkbox or a select. */
export function SchemaFieldInput({ id, field, value, onChange, error, secretNames, extraHint }: SchemaFieldInputProps) {
  const hint = hasHint(field, extraHint) ? 'hint' : undefined;
  const describedby = describedBy(id, hint, error);
  if (field.kind === 'boolean') {
    return (
      <div className={error ? 'field field-checkbox field-invalid' : 'field field-checkbox'}>
        <input
          id={id}
          name={id}
          type="checkbox"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedby}
        />
        <div>
          <label htmlFor={id}>
            <FieldLabel field={field} />
          </label>
          <FieldHint id={id} field={field} extra={extraHint} />
          <FieldError id={id} error={error} />
        </div>
      </div>
    );
  }

  const text = typeof value === 'string' ? value : '';
  let control: ReactNode;
  if (field.kind === 'enum' || field.kind === 'secret') {
    const options: Array<{ value: string; label: string; data: boolean }> = [];
    if (field.kind === 'secret') {
      options.push({ value: '', label: t('schemaField.secretNone'), data: false });
      for (const name of secretNames) options.push({ value: name, label: name, data: true });
      // A stored name of a secret that the tenant does not have: show it, thus the form keeps it.
      if (text !== '' && !secretNames.includes(text)) options.push({ value: text, label: t('schemaField.secretMissing', { name: text }), data: false });
    } else {
      if (!field.required || !field.options.some((option) => String(option) === text)) {
        options.push({ value: '', label: t('schemaField.enumNone'), data: false });
      }
      for (const option of field.options) options.push({ value: String(option), label: String(option), data: true });
      if (text !== '' && !field.options.some((option) => String(option) === text)) {
        options.push({ value: text, label: t('schemaField.enumUnknown', { value: text }), data: false });
      }
    }
    control = (
      <select
        id={id}
        name={id}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        aria-required={field.required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedby}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} translate={option.data ? 'no' : undefined}>
            {option.label}
          </option>
        ))}
      </select>
    );
  } else {
    const inputMode =
      field.kind === 'integer' ? 'numeric' : field.kind === 'number' ? 'decimal' : field.format === 'uri' || field.host ? 'url' : undefined;
    control = (
      <input
        id={id}
        name={id}
        type={field.format === 'email' ? 'email' : 'text'}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        aria-required={field.required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedby}
        autoComplete="off"
        spellCheck={false}
        inputMode={inputMode}
      />
    );
  }
  return (
    <div className={error ? 'field field-invalid' : 'field'}>
      <label htmlFor={id}>
        <FieldLabel field={field} />
      </label>
      <FieldHint id={id} field={field} extra={extraHint} />
      {control}
      <FieldError id={id} error={error} />
    </div>
  );
}
