/*
 * The test-only pseudo-locales of record 0020. Only test and development builds load this
 * module (VITE_OATHID_PSEUDO_LOCALES=1, or the Vite development server). A production build
 * and the published packages do not contain it. `yarn check:bundle` makes sure of that.
 *
 * en-XA: accented letters, about 30% longer, inside "［" and "］".
 * ar-XB: right-to-left text, and the direction "rtl".
 * The `{name}` placeholders stay unchanged.
 */

const ACCENTS: Record<string, string> = Object.fromEntries(
  [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter, i) => [
    letter,
    [...'áƀçďéƒĝĥíĵķĺɱñóƥʠŕšţúṽŵẋýžÁƁÇĎÉƑĜĤÍĴĶĹṀÑÓƤǪŔŠŢÚṼŴẊÝŽ'][i]!,
  ]),
);

const EN_XA = 'en-xa';
const AR_XB = 'ar-xb';

export const pseudoLocales = {
  /** Return true if the locale is a pseudo-locale. */
  has(locale: string): boolean {
    const lower = locale.toLowerCase();
    return lower === EN_XA || lower === AR_XB;
  },

  /** Return the direction of a pseudo-locale, else undefined. */
  direction(locale: string): 'ltr' | 'rtl' | undefined {
    return locale.toLowerCase() === AR_XB ? 'rtl' : undefined;
  },

  /** Transform a text template. The `{name}` placeholders stay unchanged. */
  transform(text: string, locale: string): string {
    const lower = locale.toLowerCase();
    if (lower === EN_XA) {
      const accented = text.replace(/\{\w+\}|[A-Za-z]/g, (part) => (part.length === 1 ? (ACCENTS[part] ?? part) : part));
      return `［${accented} ${'~'.repeat(Math.max(2, Math.ceil(text.length * 0.3)))}］`;
    }
    if (lower === AR_XB) {
      return `‮${text}‬`;
    }
    return text;
  },
};
