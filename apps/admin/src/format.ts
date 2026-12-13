// Helpers that change API values to text.

/** Show an RFC 3339 time in UTC, for example "2026-12-01 10:00:00 UTC". */
export function formatTime(value: unknown): string {
  if (typeof value !== 'string' || value === '') return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

/** Show any value as short text. */
export function formatValue(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.length ? value.map(formatValue).join(', ') : '—';
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const type = typeof obj.type === 'string' ? obj.type : undefined;
    const id = typeof obj.id === 'string' ? obj.id : undefined;
    if (type && id) return `${type} ${id}`;
    if (id) return id;
    return JSON.stringify(value);
  }
  return String(value);
}

export function formatBoolean(value: unknown): string {
  if (value === true) return 'Yes';
  if (value === false) return 'No';
  return '—';
}

/** Find the main identifier of an identity in its traits. */
export function identityLabel(identity: { id: string; traits?: Record<string, unknown> }): string {
  const traits = identity.traits ?? {};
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
