import { mergePatchOf } from '../api/merge-patch';
import { WEBHOOK_EVENT_TYPES, type Webhook, type WebhookCreate, type WebhookEventType, type WebhookUpdate } from '../api/types';
import { t } from '../i18n';
import { CheckboxField, describedBy, TextAreaField, TextField } from './fields';

/** The values of the webhook form. */
export interface WebhookValues {
  url: string;
  /** The selected event types. A type that the app does not know stays. */
  event_types: string[];
  enabled: boolean;
  description: string;
}

export const WEBHOOK_FIELDS = ['url', 'event_types', 'enabled', 'description'] as const;

export const WEBHOOK_POINTERS: Record<string, (typeof WEBHOOK_FIELDS)[number]> = {
  url: 'url',
  event_types: 'event_types',
  enabled: 'enabled',
  description: 'description',
};

export const EMPTY_WEBHOOK_VALUES: WebhookValues = { url: '', event_types: [], enabled: true, description: '' };

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !value.includes('#');
  } catch {
    return false;
  }
}

export function validateWebhook(values: WebhookValues): Partial<Record<keyof WebhookValues, string>> {
  const errors: Partial<Record<keyof WebhookValues, string>> = {};
  const url = values.url.trim();
  if (!url) errors.url = t('webhookForm.error.urlMissing');
  else if (!isHttpUrl(url) || url.length > 2048) errors.url = t('webhookForm.error.url');
  if (values.event_types.length === 0) errors.event_types = t('webhookForm.error.eventTypes');
  if (values.description.length > 1000) errors.description = t('field.error.tooLong');
  return errors;
}

/** The members of a webhook that the form sends. */
export function webhookRequest(values: WebhookValues): WebhookCreate & WebhookUpdate {
  return {
    url: values.url.trim(),
    // The event types that the app does not know come from the server. The server accepts them.
    event_types: values.event_types as WebhookEventType[],
    enabled: values.enabled,
    description: values.description.trim(),
  };
}

/** Make the form values of a webhook. */
export function webhookToValues(hook: Webhook): WebhookValues {
  return {
    url: hook.url ?? '',
    event_types: Array.isArray(hook.event_types) ? [...hook.event_types] : [],
    enabled: hook.enabled === true,
    description: hook.description ?? '',
  };
}

/** The update request: a JSON Merge Patch with the changed members only. */
export function webhookPatch(base: Webhook, values: WebhookValues): WebhookUpdate {
  return mergePatchOf(webhookRequest(webhookToValues(base)), webhookRequest(values)) as WebhookUpdate;
}

/** The event types of the list: the known types, then the other types of the webhook. */
function eventTypeList(selected: readonly string[]): string[] {
  return [...WEBHOOK_EVENT_TYPES, ...selected.filter((type) => !(WEBHOOK_EVENT_TYPES as readonly string[]).includes(type))];
}

/** The description of an event type in the UI locale, or nothing for a type that the app does not know. */
function eventTypeText(type: string): string | null {
  const key = `eventType.${type}`;
  const text = t(key);
  return text === key ? null : text;
}

interface WebhookFieldsProps {
  values: WebhookValues;
  set: <K extends keyof WebhookValues>(name: K) => (value: WebhookValues[K]) => void;
  errors: Partial<Record<keyof WebhookValues, string>>;
}

export function WebhookFields({ values, set, errors }: WebhookFieldsProps) {
  const error = errors.event_types;
  const toggle = (type: string, on: boolean) => {
    const others = values.event_types.filter((selected) => selected !== type);
    // Keep the sequence of the list.
    set('event_types')(on ? eventTypeList([...others, type]).filter((item) => [...others, type].includes(item)) : others);
  };
  return (
    <>
      <TextField
        id="url"
        label={t('webhookForm.url')}
        value={values.url}
        onChange={set('url')}
        required
        hint={t('webhookForm.urlHint')}
        error={errors.url}
        autoComplete="off"
        spellCheck={false}
        inputMode="url"
      />
      <fieldset
        id="event_types"
        tabIndex={-1}
        className={error ? 'field-group field-invalid' : 'field-group'}
        aria-describedby={describedBy('event_types', 'hint', error)}
      >
        <legend>
          {t('webhookForm.eventTypes')}
          <span className="required">{t('field.required')}</span>
        </legend>
        <p id="event_types-hint" className="hint">
          {t('webhookForm.eventTypesHint')}
        </p>
        <ul className="plain-list check-list">
          {eventTypeList(values.event_types).map((type) => {
            const text = eventTypeText(type);
            return (
              <li key={type} className="field-checkbox">
                <input
                  id={`event-${type}`}
                  type="checkbox"
                  checked={values.event_types.includes(type)}
                  onChange={(e) => toggle(type, e.target.checked)}
                />
                <label htmlFor={`event-${type}`}>
                  {text && <>{text} </>}
                  <code>{type}</code>
                </label>
              </li>
            );
          })}
        </ul>
        {error && (
          <p id="event_types-error" className="field-error">
            <span className="visually-hidden">{t('field.errorPrefix')}</span>
            {error}
          </p>
        )}
      </fieldset>
      <CheckboxField
        id="enabled"
        label={t('webhookForm.enabled')}
        checked={values.enabled}
        onChange={set('enabled')}
        hint={t('webhookForm.enabledHint')}
        error={errors.enabled}
      />
      <TextAreaField
        id="description"
        label={t('webhookForm.description')}
        value={values.description}
        onChange={set('description')}
        error={errors.description}
        rows={3}
      />
    </>
  );
}
