import { createRequire } from 'node:module';
import { expect, type Page } from '@playwright/test';
import { pressTab } from './browsers';

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core/axe.min.js');

/*
 * axe-core (MPL-2.0) is permitted by a CNCF exception only as an unmodified, separate
 * component. Thus the tests inject the unchanged axe.min.js and call axe.run() directly.
 * Do not add wrappers such as @axe-core/playwright.
 */

/** The axe-core rule tags for WCAG 2.2 level AA, and the best practices. */
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

interface AxeViolation {
  id: string;
  impact: string | null;
  help: string;
  nodes: Array<{ target: unknown; failureSummary?: string }>;
}

function format(violations: AxeViolation[]): string {
  return violations
    .map((v) => `${v.id} (${v.impact}): ${v.help}\n${v.nodes.map((n) => `  ${JSON.stringify(n.target)} ${n.failureSummary ?? ''}`).join('\n')}`)
    .join('\n');
}

/** Run axe-core on the page, also in shadow roots, and expect no violations. */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  const loaded = await page.evaluate(() => typeof (window as unknown as { axe?: unknown }).axe === 'object');
  if (!loaded) {
    await page.addScriptTag({ path: axePath });
  }
  const violations = await page.evaluate(async (tags) => {
    const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: unknown[] }> } }).axe;
    const result = await axe.run(document, {
      runOnly: { type: 'tag', values: tags },
      resultTypes: ['violations'],
    });
    return result.violations;
  }, AXE_TAGS);
  expect(violations as AxeViolation[], format(violations as AxeViolation[])).toEqual([]);
}

/**
 * Move through the page with the Tab key. Expect that each control gets the focus,
 * and that each focused control shows a visible focus indicator.
 */
export async function expectKeyboardFocusVisible(page: Page, maxTabs = 60): Promise<void> {
  const total = await page.evaluate(() => {
    const selector =
      'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    let count = 0;
    /* The Tab key moves to one radio button of a group, and the arrow keys move in the group. Thus count each group one time. */
    const radioGroups = new Set<string>();
    const isNewControl = (el: HTMLElement): boolean => {
      if (!(el instanceof HTMLInputElement) || el.type !== 'radio' || !el.name) return true;
      const group = `${el.form ? Array.from(document.forms).indexOf(el.form) : -1}:${el.name}`;
      if (radioGroups.has(group)) return false;
      radioGroups.add(group);
      return true;
    };
    const walk = (root: Document | ShadowRoot) => {
      for (const el of Array.from(root.querySelectorAll<HTMLElement>('*'))) {
        if (el.matches(selector)) {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          if (rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && isNewControl(el)) {
            count++;
          }
        }
        if (el.shadowRoot) {
          walk(el.shadowRoot);
        }
      }
    };
    walk(document);
    return count;
  });

  /* Start the Tab sequence at the top of the page, before the first control. */
  await page.evaluate(() => {
    const start = document.createElement('span');
    start.id = 'oathid-test-focus-start';
    start.tabIndex = -1;
    document.body.prepend(start);
    start.focus();
  });
  const seen = new Set<string>();
  for (let i = 0; i < maxTabs; i++) {
    await pressTab(page);
    const info = await page.evaluate(() => {
      let el: Element | null = document.activeElement;
      while (el?.shadowRoot?.activeElement) {
        el = el.shadowRoot.activeElement;
      }
      if (!el || el === document.body) {
        return null;
      }
      const path: string[] = [];
      let node: Node | null = el;
      while (node && node !== document) {
        if (node instanceof ShadowRoot) {
          path.unshift('#shadow');
          node = node.host;
          continue;
        }
        const element = node as Element;
        const parent = element.parentNode;
        const index = parent ? Array.from(parent.children).indexOf(element) : 0;
        path.unshift(`${element.tagName.toLowerCase()}[${index}]`);
        node = parent;
      }
      const style = getComputedStyle(el);
      /* The default focus ring of the browser (outline style "auto") is visible too. */
      const outline =
        style.outlineStyle !== 'none' && (style.outlineStyle === 'auto' || parseFloat(style.outlineWidth) >= 2);
      const shadow = style.boxShadow !== 'none' && style.boxShadow !== '';
      return { id: path.join('>'), visible: outline || shadow, label: el.outerHTML.slice(0, 120) };
    });
    if (!info || seen.has(info.id)) {
      break;
    }
    seen.add(info.id);
    expect(info.visible, `No visible focus indicator on ${info.label}`).toBe(true);
  }
  await page.evaluate(() => document.getElementById('oathid-test-focus-start')?.remove());
  expect(seen.size, 'The Tab key did not reach each control').toBeGreaterThanOrEqual(total);
}
