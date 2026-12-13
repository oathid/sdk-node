import { describe, expect, it } from 'vitest';
import { newTraceId, parseTraceparent, traceparent } from '../src/index.js';

describe('trace context', () => {
  it('makes trace IDs of 32 hexadecimal characters', () => {
    expect(newTraceId()).toMatch(/^[0-9a-f]{32}$/);
    expect(newTraceId()).not.toBe(newTraceId());
  });

  it('makes and reads traceparent values', () => {
    const id = newTraceId();
    const value = traceparent(id);
    expect(value).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    expect(parseTraceparent(value)).toBe(id);
  });

  it('refuses values that are not correct', () => {
    expect(parseTraceparent('00-00000000000000000000000000000000-0000000000000001-01')).toBeUndefined();
    expect(parseTraceparent('xx')).toBeUndefined();
    expect(parseTraceparent(null)).toBeUndefined();
  });
});
