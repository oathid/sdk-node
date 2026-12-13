import { describe, expect, it } from 'vitest';
import {
  EmailCodeLockedError,
  FlowExpiredError,
  OathIDError,
  ProblemError,
  RateLimitedError,
  StepMismatchError,
  errorFromResponse,
  isProblem,
  parseRetryAfter,
  problemToError,
} from '../src/index.js';

const problem = (code: string, status: number) => ({
  type: `https://docs.oathid.dev/errors/${code}`,
  title: 'A title.',
  status,
  code,
  trace_id: '4bf92f3577b34da6a3ce929d0e0e4736',
});

describe('problemToError', () => {
  it('maps step_mismatch to StepMismatchError', () => {
    const error = problemToError(problem('step_mismatch', 409), 409);
    expect(error).toBeInstanceOf(StepMismatchError);
    expect(error).toBeInstanceOf(ProblemError);
    expect(error).toBeInstanceOf(OathIDError);
    expect(error.code).toBe('step_mismatch');
    expect(error.status).toBe(409);
    expect(error.traceId).toBe('4bf92f3577b34da6a3ce929d0e0e4736');
    expect(error.type).toBe('https://docs.oathid.dev/errors/step_mismatch');
  });

  it('maps flow_expired to FlowExpiredError', () => {
    expect(problemToError(problem('flow_expired', 410), 410)).toBeInstanceOf(FlowExpiredError);
  });

  it('maps rate_limited to RateLimitedError with the Retry-After value', () => {
    const error = problemToError(problem('rate_limited', 429), 429, new Headers({ 'Retry-After': '30' }));
    expect(error).toBeInstanceOf(RateLimitedError);
    expect((error as RateLimitedError).retryAfter).toBe(30);
  });

  it('maps email_code_locked to EmailCodeLockedError, which is also a RateLimitedError', () => {
    const error = problemToError(problem('email_code_locked', 429), 429, new Headers({ 'Retry-After': '900' }));
    expect(error).toBeInstanceOf(EmailCodeLockedError);
    expect(error).toBeInstanceOf(RateLimitedError);
    expect(error.code).toBe('email_code_locked');
    expect((error as EmailCodeLockedError).retryAfter).toBe(900);
  });

  it('keeps rate_limited for the other 429 problems', () => {
    expect(problemToError(problem('rate_limited', 429), 429)).not.toBeInstanceOf(EmailCodeLockedError);
  });

  it('uses the status when the problem has no code', () => {
    expect(problemToError({ title: 'Gone' }, 410)).toBeInstanceOf(FlowExpiredError);
    expect(problemToError({ title: 'Slow down' }, 429)).toBeInstanceOf(RateLimitedError);
    const generic = problemToError({ title: 'Teapot' }, 418);
    expect(generic.constructor).toBe(ProblemError);
    expect(generic.code).toBe('http_418');
  });

  it('keeps the field errors of a validation problem', () => {
    const error = problemToError(
      { ...problem('identifier_taken', 409), errors: [{ pointer: '/traits/email', code: 'identifier_taken' }] },
      409,
    );
    expect(error.constructor).toBe(ProblemError);
    expect(error.errors).toEqual([{ pointer: '/traits/email', code: 'identifier_taken' }]);
    expect(error.message).toBe('A title.');
  });
});

describe('errorFromResponse', () => {
  it('reads a problem+json body', async () => {
    const response = new Response(JSON.stringify(problem('step_mismatch', 409)), {
      status: 409,
      headers: { 'Content-Type': 'application/problem+json' },
    });
    const error = await errorFromResponse(response);
    expect(error).toBeInstanceOf(StepMismatchError);
  });

  it('makes a problem from a body that is not JSON', async () => {
    const response = new Response('<html>bad gateway</html>', { status: 502, statusText: 'Bad Gateway' });
    const error = await errorFromResponse(response);
    expect(error.code).toBe('http_502');
    expect(error.status).toBe(502);
    expect(error.message).toBe('Bad Gateway');
  });

  it('makes a problem from an empty body', async () => {
    const error = await errorFromResponse(new Response(null, { status: 500 }));
    expect(error.code).toBe('http_500');
  });
});

describe('parseRetryAfter', () => {
  it('reads seconds', () => {
    expect(parseRetryAfter('120')).toBe(120);
  });

  it('reads an HTTP date', () => {
    const now = Date.parse('2026-12-13T20:00:00Z');
    expect(parseRetryAfter('Sun, 13 Dec 2026 20:00:30 GMT', now)).toBe(30);
  });

  it('returns undefined for a value that is not correct', () => {
    expect(parseRetryAfter('soon')).toBeUndefined();
    expect(parseRetryAfter(null)).toBeUndefined();
  });
});

describe('isProblem', () => {
  it('accepts problem objects and refuses other values', () => {
    expect(isProblem(problem('x', 400))).toBe(true);
    expect(isProblem({ id: 'flw_1', state: 'active' })).toBe(false);
    expect(isProblem(null)).toBe(false);
    expect(isProblem([])).toBe(false);
  });
});
