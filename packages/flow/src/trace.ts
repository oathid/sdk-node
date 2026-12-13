/*
 * W3C Trace Context (https://www.w3.org/TR/trace-context/). The flow SDK sends a
 * `traceparent` header on each request. All requests of one flow use one trace ID. Thus
 * the server logs of a flow have the same trace ID, and support can find them.
 * The SDK sends no data to a third party.
 */

function randomHex(bytes: number): string {
  const data = new Uint8Array(bytes);
  for (;;) {
    globalThis.crypto.getRandomValues(data);
    if (data.some((b) => b !== 0)) {
      return Array.from(data, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  }
}

/** Make a new trace ID: 32 lowercase hexadecimal characters, not all zero. */
export function newTraceId(): string {
  return randomHex(16);
}

/** Make a `traceparent` value for a trace ID, with a new parent ID and the flag "sampled". */
export function traceparent(traceId: string): string {
  return `00-${traceId}-${randomHex(8)}-01`;
}

/** Read the trace ID of a `traceparent` value. Returns undefined if the value is not correct. */
export function parseTraceparent(value: string | null | undefined): string | undefined {
  const match = /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/.exec(value ?? '');
  if (!match || /^0+$/.test(match[1]!) || /^0+$/.test(match[2]!)) {
    return undefined;
  }
  return match[1];
}
