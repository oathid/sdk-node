import { expect, type Page } from '@playwright/test';

/*
 * The differences between the browser engines that the UI tests must know (record 0023).
 * The tests run in Chromium, Firefox and WebKit. Use these helpers, not the raw calls,
 * thus each test does the same check in each engine.
 */

/** The browser engine of the page: "chromium", "firefox" or "webkit". A persistent context gives "unknown". */
export function browserEngine(page: Page): string {
  return page.context().browser()?.browserType().name() ?? 'unknown';
}

/*
 * WebKit on macOS obeys the keyboard navigation option of the system. By default, Tab
 * moves the focus to the text fields only, and Option+Tab moves it to each control.
 * Safari does the same. On Linux, Tab moves the focus to each control in all engines.
 */
function nextControlKey(page: Page): string {
  return process.platform === 'darwin' && browserEngine(page) === 'webkit' ? 'Alt+Tab' : 'Tab';
}

/** Move the focus to the next control, as a keyboard user does. Use this, not page.keyboard.press('Tab'). */
export async function pressTab(page: Page): Promise<void> {
  await page.keyboard.press(nextControlKey(page));
}

/**
 * Let the page read the clipboard. Chromium must have the two clipboard permissions.
 * WebKit knows only "clipboard-read", because it lets a page write after a keyboard event.
 * Firefox knows neither permission.
 */
export async function grantClipboardRead(page: Page): Promise<void> {
  const engine = browserEngine(page);
  if (engine === 'chromium') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  } else if (engine === 'webkit') {
    await page.context().grantPermissions(['clipboard-read']);
  }
}

/**
 * Emulate the forced-colors mode, and make sure that the page matches the media query.
 * Thus a forced-colors gate cannot pass in an engine that ignores the emulation.
 */
export async function emulateForcedColors(page: Page): Promise<void> {
  await page.emulateMedia({ forcedColors: 'active' });
  expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches), 'forced-colors: active').toBe(true);
}
