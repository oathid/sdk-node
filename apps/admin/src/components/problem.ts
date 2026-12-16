import type { ProblemFieldError } from '../api/types';
import { contrastError, contrastErrorText } from '../contrast';
import { t } from '../i18n';
import { fieldErrorText, fieldOfPointer } from './fields';

/** The parts of a problem that a form uses. An AdminApiError has them. */
export interface FormProblem {
  code: string | undefined;
  fieldErrors: ProblemFieldError[];
}

export interface MappedProblem<F extends string> {
  /** The error text of each field, by field id. Only the first error of a field shows. */
  fields: Partial<Record<F, string>>;
  /**
   * The texts of the field errors that have no field. The contrast errors are not in this
   * list, because FormError shows them in a list of their own.
   */
  unmatched: string[];
}

/**
 * Map the field errors of a problem to the fields of a form.
 * `pointers` maps JSON Pointer paths (without the first slash) to field ids. `problemFields`
 * maps a problem code without pointers, for example "identifier_taken", to a field and a text.
 * `fieldTexts` gives the text of a field error code for a field, in place of the general text
 * of the code. A contrast error with a field gets the text of the contrast error.
 */
export function mapProblem<F extends string>(
  problem: FormProblem,
  pointers: Record<string, F>,
  problemFields?: Partial<Record<string, { field: F; text: string }>>,
  fieldTexts?: Partial<Record<F, Partial<Record<string, string>>>>,
): MappedProblem<F> {
  const fields: Partial<Record<F, string>> = {};
  const unmatched: string[] = [];
  for (const fieldError of problem.fieldErrors) {
    const field = fieldOfPointer(fieldError.pointer, pointers) as F | undefined;
    const contrast = contrastError(fieldError);
    // Only an own member of fieldTexts gives a text: a code such as "toString" does not.
    const texts = field ? fieldTexts?.[field] : undefined;
    const custom = texts && Object.hasOwn(texts, fieldError.code) ? texts[fieldError.code] : undefined;
    const text = contrast
      ? contrastErrorText(contrast)
      : (custom ?? fieldErrorText(fieldError.code, typeof fieldError.detail === 'string' ? fieldError.detail : undefined));
    if (field) {
      fields[field] ??= text;
    } else if (!contrast) {
      unmatched.push(t('form.unmatched', { pointer: fieldError.pointer || '/', text }));
    }
  }
  const byCode = problem.code ? problemFields?.[problem.code] : undefined;
  if (byCode) fields[byCode.field] ??= byCode.text;
  return { fields, unmatched };
}
