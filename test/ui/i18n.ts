import { expect, type Page } from '@playwright/test';

/*
 * Test helpers for the pseudo-locales of record 0020.
 * en-XA: each text is accented, longer, and inside the markers "［" and "］".
 * ar-XB: each text is right-to-left, and the page has dir="rtl".
 */

/** Expect that each visible text with letters is transformed by the pseudo-locale en-XA. */
export async function expectAllTextTransformed(page: Page): Promise<void> {
  const failures = await page.evaluate(() => {
    const out: string[] = [];
    const skip = (el: Element | null): boolean => {
      for (let node = el; node; node = node.parentElement) {
        if (['SCRIPT', 'STYLE', 'PRE', 'CODE', 'TEXTAREA', 'TITLE'].includes(node.tagName)) {
          return true;
        }
        if (node.getAttribute('translate') === 'no' || node.hasAttribute('data-i18n-skip')) {
          return true;
        }
      }
      return false;
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      if (!/\p{L}/u.test(text) || skip(node.parentElement)) {
        continue;
      }
      const el = node.parentElement;
      if (el && (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') && !el.closest('.oathid-visually-hidden')) {
        continue;
      }
      if (!text.includes('［') && !text.includes('］')) {
        out.push(text.trim());
      }
    }
    return out;
  });
  expect(failures, `Texts that the pseudo-locale did not transform: ${JSON.stringify(failures.slice(0, 10))}`).toEqual([]);
}

/** Expect that the page has no horizontal overflow. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'The page has a horizontal overflow').toBeLessThanOrEqual(0);
}
