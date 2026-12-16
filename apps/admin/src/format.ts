// Helpers that change API values to text in the UI locale.
import { locale, t } from './i18n';

function dateFormat(): Intl.DateTimeFormat {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
    timeZoneName: 'short',
  };
  try {
    return new Intl.DateTimeFormat(locale, options);
  } catch {
    return new Intl.DateTimeFormat('en', options);
  }
}

let dates: Intl.DateTimeFormat | null = null;
let numbers: Intl.NumberFormat | null = null;

/** Show an RFC 3339 time in UTC in the UI locale, for example "Dec 1, 2026, 10:00:00 UTC" in English. */
export function formatTime(value: unknown): string {
  if (typeof value !== 'string' || value === '') return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  dates ??= dateFormat();
  return dates.format(date);
}

/** Show a number in the UI locale, for example "1,234" in English. */
export function formatNumber(value: number): string {
  if (!numbers) {
    try {
      numbers = new Intl.NumberFormat(locale);
    } catch {
      numbers = new Intl.NumberFormat('en');
    }
  }
  return numbers.format(value);
}

/** Show any value as short text. */
export function formatValue(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return formatNumber(value);
  if (typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.length ? value.map(formatValue).join(', ') : '—';
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const type = typeof obj.type === 'string' ? obj.type : undefined;
    const id = typeof obj.id === 'string' ? obj.id : undefined;
    // An audit actor or target is {type, id}. The id can be null, for example for "system".
    if (type && id) return `${type} ${id}`;
    if (id) return id;
    if (type && (obj.id === null || obj.id === undefined)) return type;
    return JSON.stringify(value);
  }
  return String(value);
}

export function formatBoolean(value: unknown): string {
  if (value === true) return t('common.yes');
  if (value === false) return t('common.no');
  return '—';
}

/** Find the main identifier of an identity: the first identifier, else a trait, else the ID. */
export function identityLabel(identity: { id: string; traits?: unknown; identifiers?: unknown }): string {
  if (Array.isArray(identity.identifiers)) {
    const first = identity.identifiers.find(
      (i): i is { value: string } => typeof (i as { value?: unknown })?.value === 'string' && (i as { value: string }).value !== '',
    );
    if (first) return first.value;
  }
  const traits = identity.traits && typeof identity.traits === 'object' ? (identity.traits as Record<string, unknown>) : {};
  for (const name of ['email', 'username', 'phone']) {
    const value = traits[name];
    if (typeof value === 'string' && value) return value;
  }
  return identity.id;
}

/** Return the fields of an object that are not in the known list. */
export function unknownFields(value: Record<string, unknown>, known: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(value)) {
    if (!known.includes(key)) out[key] = field;
  }
  return out;
}

/** Show a token endpoint authentication method as text. */
export function authMethodLabel(value: unknown): string {
  switch (value) {
    case 'none':
      return t('authMethod.none');
    case 'client_secret_basic':
      return t('authMethod.clientSecretBasic');
    case 'client_secret_post':
      return t('authMethod.clientSecretPost');
    case 'private_key_jwt':
      return t('authMethod.privateKeyJwt');
    default:
      return formatValue(value);
  }
}
