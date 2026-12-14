// JSON Merge Patch (RFC 7396). The Admin API updates a theme and a webhook with a merge
// patch: the server merges the members of the patch into the current document, and a null
// member removes the member. Thus an update sends only the changes, and null for each
// member that the form removed.

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => same(item, b[i]));
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && same(a[key], b[key]));
  }
  return false;
}

/**
 * Make the merge patch that changes `before` into `after`. Members with the same value are
 * not in the patch. A member of `before` that `after` does not have, or that is null or
 * undefined in `after`, is null in the patch. Objects get a patch of their members. Arrays
 * and other values replace the value of `before`. An object in `before` that `after`
 * replaces with an empty object gets a null member for each member of `before`.
 */
export function mergePatchOf(beforeDocument: object, afterDocument: object): Record<string, unknown> {
  const before = beforeDocument as Record<string, unknown>;
  const after = afterDocument as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(before)) {
    if (before[key] !== undefined && before[key] !== null && (!Object.hasOwn(after, key) || after[key] === undefined || after[key] === null)) {
      patch[key] = null;
    }
  }
  for (const [key, value] of Object.entries(after)) {
    if (value === undefined || value === null) continue;
    const old = before[key];
    if (same(old, value)) continue;
    patch[key] = isObject(old) && isObject(value) ? mergePatchOf(old, value) : (value as Json);
  }
  return patch;
}

/** Apply a merge patch to a document (RFC 7396, section 2). The tests use it to prove mergePatchOf. */
export function applyMergePatch(target: unknown, patch: unknown): unknown {
  if (!isObject(patch)) return patch;
  const out: Record<string, unknown> = isObject(target) ? { ...target } : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete out[key];
    else out[key] = applyMergePatch(out[key], value);
  }
  return out;
}
