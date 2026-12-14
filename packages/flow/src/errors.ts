import type { FieldError, Problem } from './types';

/** The base class of each error of the SDK. `code` is a stable string. */
export class OathIDError extends Error {
  readonly code: string;

  constructor(code: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'OathIDError';
    this.code = code;
  }
}

/** The server returned a problem (RFC 9457). */
export class ProblemError extends OathIDError {
  readonly status: number;
  readonly type: string;
  readonly title: string;
  readonly detail: string | undefined;
  readonly traceId: string | undefined;
  readonly errors: FieldError[];
  /** The full problem object, with all extension members. */
  readonly problem: Problem;

  constructor(problem: Problem, status: number) {
    const code = problem.code ?? `http_${status}`;
    super(code, problem.title ?? problem.detail ?? `The request failed with status ${status}.`);
    this.name = 'ProblemError';
    this.problem = problem;
    this.status = problem.status ?? status;
    this.type = problem.type ?? 'about:blank';
    this.title = problem.title ?? '';
    this.detail = problem.detail;
    this.traceId = problem.trace_id;
    this.errors = Array.isArray(problem.errors) ? problem.errors : [];
  }
}

/** `409 step_mismatch`: the step is not the current step. Read the flow again. */
export class StepMismatchError extends ProblemError {
  constructor(problem: Problem, status: number) {
    super(problem, status);
    this.name = 'StepMismatchError';
  }
}

/** `403 csrf_invalid`: the `X-OathID-CSRF` header of a session request is missing or not correct. */
export class CsrfInvalidError extends ProblemError {
  constructor(problem: Problem, status: number) {
    super(problem, status);
    this.name = 'CsrfInvalidError';
  }
}

/**
 * `403 reauthentication_required`: the request needs a recent sign-in. Start a `step_up`
 * flow. `maxAge` is the `max_age` member of the problem, if the server sent it.
 */
export class ReauthenticationRequiredError extends ProblemError {
  readonly maxAge: number | undefined;

  constructor(problem: Problem, status: number) {
    super(problem, status);
    this.name = 'ReauthenticationRequiredError';
    this.maxAge = typeof problem.max_age === 'number' ? problem.max_age : undefined;
  }
}

/** `410 flow_expired`: the flow expired. Start a new flow. */
export class FlowExpiredError extends ProblemError {
  constructor(problem: Problem, status: number) {
    super(problem, status);
    this.name = 'FlowExpiredError';
  }
}

/** `429 rate_limited`: the risk engine or a rate limit stopped the step. */
export class RateLimitedError extends ProblemError {
  /** The number of seconds from the `Retry-After` header, if the server sent it. */
  readonly retryAfter: number | undefined;

  constructor(problem: Problem, status: number, retryAfter?: number) {
    super(problem, status);
    this.name = 'RateLimitedError';
    this.retryAfter = retryAfter;
  }
}

/**
 * `429 email_code_locked`: too many incorrect email codes for this email address.
 * The lock applies only to email codes. A passkey sign-in stays possible.
 */
export class EmailCodeLockedError extends RateLimitedError {
  constructor(problem: Problem, status: number, retryAfter?: number) {
    super(problem, status, retryAfter);
    this.name = 'EmailCodeLockedError';
  }
}

/** The request did not get a response, for example because the network is down. */
export class NetworkError extends OathIDError {
  constructor(cause: unknown) {
    super('network_error', 'The request did not get a response from the server.', { cause });
    this.name = 'NetworkError';
  }
}

/** Codes of the passkey errors. */
export type PasskeyErrorCode =
  | 'passkey_unsupported'
  | 'passkey_cancelled'
  | 'passkey_aborted'
  | 'passkey_exists'
  | 'passkey_security'
  | 'passkey_failed';

/** A WebAuthn ceremony did not complete. */
export class PasskeyError extends OathIDError {
  override readonly code: PasskeyErrorCode;

  constructor(code: PasskeyErrorCode, message: string, cause?: unknown) {
    super(code, message, { cause });
    this.name = 'PasskeyError';
    this.code = code;
  }
}

/** Return true if the value has the form of a problem object. */
export function isProblem(value: unknown): value is Problem {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const p = value as Record<string, unknown>;
  return (
    typeof p.code === 'string' ||
    typeof p.title === 'string' ||
    (typeof p.type === 'string' && typeof p.status === 'number')
  );
}

/** Read a `Retry-After` value: a number of seconds or an HTTP date. */
export function parseRetryAfter(value: string | null | undefined, now: number = Date.now()): number | undefined {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }
  const time = Date.parse(trimmed);
  if (Number.isNaN(time)) {
    return undefined;
  }
  return Math.max(0, Math.ceil((time - now) / 1000));
}

/** Make the typed error for a problem. The `code` selects the class. The status is the fallback. */
export function problemToError(problem: Problem, status: number, headers?: Headers): ProblemError {
  const code = problem.code;
  if (code === 'step_mismatch') {
    return new StepMismatchError(problem, status);
  }
  if (code === 'csrf_invalid') {
    return new CsrfInvalidError(problem, status);
  }
  if (code === 'reauthentication_required') {
    return new ReauthenticationRequiredError(problem, status);
  }
  if (code === 'flow_expired' || (code === undefined && status === 410)) {
    return new FlowExpiredError(problem, status);
  }
  if (code === 'email_code_locked') {
    return new EmailCodeLockedError(problem, status, parseRetryAfter(headers?.get('Retry-After')));
  }
  if (code === 'rate_limited' || (code === undefined && status === 429)) {
    return new RateLimitedError(problem, status, parseRetryAfter(headers?.get('Retry-After')));
  }
  return new ProblemError(problem, status);
}

/**
 * Make the typed error for an HTTP response that is not a success.
 * If the problem has no `trace_id`, the error uses `fallbackTraceId`, for example the trace ID
 * of the `traceparent` of the request.
 */
export async function errorFromResponse(response: Response, fallbackTraceId?: string): Promise<ProblemError> {
  let body: unknown;
  try {
    const text = await response.text();
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = undefined;
  }
  const problem: Problem = isProblem(body)
    ? { ...body }
    : { title: response.statusText || `The request failed with status ${response.status}.`, status: response.status };
  if (!problem.trace_id && fallbackTraceId) {
    problem.trace_id = fallbackTraceId;
  }
  return problemToError(problem, response.status, response.headers);
}
