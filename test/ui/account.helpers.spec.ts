import { expect, test } from '@playwright/test';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import { expectAllTextTransformed, expectNoHorizontalOverflow } from './i18n';

/* These tests prove that the checks can fail. A check that cannot fail gives no protection. */

test('the axe check finds a field without a label', async ({ page }) => {
  await page.setContent('<!doctype html><html lang="en"><head><title>T</title></head><body><main><h1>T</h1><input type="text"></main></body></html>');
  await expect(expectNoAxeViolations(page)).rejects.toThrow(/label/);
});

test('the axe check finds text with low contrast', async ({ page }) => {
  await page.setContent(
    '<!doctype html><html lang="en"><head><title>T</title></head><body><main><h1>T</h1><p style="color:#bbb;background:#fff">Low contrast</p></main></body></html>',
  );
  await expect(expectNoAxeViolations(page)).rejects.toThrow(/color-contrast/);
});

test('the focus check finds a control without a visible focus indicator', async ({ page }) => {
  await page.setContent(
    '<!doctype html><html lang="en"><head><title>T</title><style>button:focus{outline:none}</style></head><body><main><h1>T</h1><button>A</button></main></body></html>',
  );
  await expect(expectKeyboardFocusVisible(page)).rejects.toThrow(/No visible focus indicator/);
});

test('the focus check finds a control that the Tab key cannot reach', async ({ page }) => {
  await page.setContent(
    '<!doctype html><html lang="en"><head><title>T</title></head><body><main><h1>T</h1><button>A</button><button tabindex="-1">B</button></main></body></html>',
  );
  await expect(expectKeyboardFocusVisible(page)).rejects.toThrow(/did not reach/);
});

test('the en-XA check finds a text that the pseudo-locale did not transform', async ({ page }) => {
  await page.setContent('<!doctype html><html lang="en-XA"><body><main><h1>［Ŝíǧñ íñ ~~］</h1><p>Plain English</p></main></body></html>');
  await expect(expectAllTextTransformed(page)).rejects.toThrow(/Plain English/);
});

test('the overflow check finds a horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.setContent('<!doctype html><html lang="en"><body style="margin:0"><main><div style="width:600px">Wide</div></main></body></html>');
  await expect(expectNoHorizontalOverflow(page)).rejects.toThrow(/horizontal overflow/);
});
