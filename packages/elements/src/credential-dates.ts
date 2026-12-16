import type { FlowNode, Step, TextNode, UnknownNode } from '@oathid/flow';
import { DEFAULT_TEXTS, interpolate } from './i18n';

/*
 * The dates of the credentials on the account page. This module is internal: the index of
 * the package does not export it.
 */

/* A time of the server in the RFC 3339 format, for example `2026-12-01T08:00:00Z`. */
const RFC3339_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

const CREDENTIAL_KEY = 'info.credential';

/**
 * Put a date for the locale into the text of each credential (key `info.credential`) of a
 * step. The server gives `created_at` in the context as an RFC 3339 time, and the English
 * text of the label contains that time. The function puts `format(created_at)` into the
 * context, and the default text with its placeholders into the label. Thus the translator
 * puts the formatted date into the text of each language.
 *
 * A label stays unchanged in these conditions:
 *
 * - The value `created_at` is not an RFC 3339 time.
 * - The text of the server is not the English default text with the values of the
 *   context. Thus the function keeps a text that the server translated.
 */
export function withCredentialDates(step: Step, format: (iso: string) => string): Step {
  const template = DEFAULT_TEXTS[CREDENTIAL_KEY]!;
  let changed = false;
  const nodes = step.nodes.map((node): FlowNode | UnknownNode => {
    const text = node.type === 'text' ? (node as TextNode).text : undefined;
    const created = text?.context?.created_at;
    if (!text || text.key !== CREDENTIAL_KEY || typeof created !== 'string' || !RFC3339_TIME.test(created)) {
      return node;
    }
    if (typeof text.text === 'string' && text.text !== interpolate(template, text.context)) {
      return node;
    }
    changed = true;
    const label = { ...text, text: template, context: { ...text.context, created_at: format(created) } };
    return { ...(node as TextNode), text: label };
  });
  return changed ? { ...step, nodes } : step;
}
