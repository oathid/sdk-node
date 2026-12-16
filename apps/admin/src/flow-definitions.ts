// The flow types and the methods of the flow definitions (oathid/sdk-node#14), as the Admin
// API accepts them (admin.yaml, FlowDefinitionUpdate).
import type { FlowMethod, FlowType } from './api/types';
import { t } from './i18n';

/**
 * The methods that the Admin API accepts for each flow type, in the default sequence. Preview 3
 * adds `password`, `sms_code` and `magic_link` to the `sign_in` and `registration` flows.
 */
export const FLOW_METHODS: Record<FlowType, readonly FlowMethod[]> = {
  sign_in: ['passkey', 'email_code', 'password', 'sms_code', 'magic_link'],
  registration: ['passkey', 'email_code', 'password', 'sms_code', 'magic_link'],
  verification: ['email_code'],
  recovery: ['email_code', 'recovery_code'],
  settings: ['passkey', 'security_key', 'totp', 'recovery_code'],
};

/** The name of a flow type in the UI locale. */
export function flowTypeLabel(type: string): string {
  const key = `flowType.${type}`;
  const text = t(key);
  return text === key ? type : text;
}

/** The name of a method in the UI locale. */
export function methodLabel(method: string): string {
  const key = `flowMethod.${method}`;
  const text = t(key);
  return text === key ? method : text;
}

/**
 * The sequence of the method list: the selected methods in their sequence, then the other
 * methods of the flow type in the default sequence.
 */
export function methodList(type: FlowType, selected: readonly string[]): string[] {
  const rest = FLOW_METHODS[type].filter((method) => !selected.includes(method));
  return [...selected, ...rest];
}

/** Move a selected method one step up (-1) or down (+1). Return the same list if it cannot move. */
export function moveMethod<T>(selected: readonly T[], method: T, step: -1 | 1): T[] {
  const from = selected.indexOf(method);
  const to = from + step;
  if (from < 0 || to < 0 || to >= selected.length) return [...selected];
  const out = [...selected];
  [out[from], out[to]] = [out[to]!, out[from]!];
  return out;
}

/** Select a method, or remove it from the selection. A new method goes to the end of the sequence. */
export function toggleMethod<T>(selected: readonly T[], method: T, on: boolean): T[] {
  if (on) return selected.includes(method) ? [...selected] : [...selected, method];
  return selected.filter((m) => m !== method);
}
