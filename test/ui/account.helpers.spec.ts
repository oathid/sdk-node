import { expect, test } from '@playwright/test';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';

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
