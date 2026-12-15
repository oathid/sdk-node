import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './axe';
import { emulateForcedColors } from './browsers';
import { expectAllTextTransformed, expectNoHorizontalOverflow } from './i18n';

/*
 * The gates of each new screen (record 0020 and the definition of done of the issues):
 * axe-core finds no WCAG 2.2 level AA violation in the light, dark and forced-colors
 * modes and in ar-XB. The screen renders in en-XA with no text that is not transformed,
 * and in ar-XB with dir="rtl" and no horizontal overflow, also at a width of 320 CSS px.
 */

export interface GateScreen {
  /** The name of the screen in the test titles. */
  name: string;
  /** The path of the screen, with its query. */
  path: string;
  /** Add the mocks of the API that the screen uses. */
  mock: (page: Page) => Promise<void>;
  /** Wait until the screen shows its contents. The default waits for the card. */
  ready?: (page: Page) => Promise<void>;
}

/** Open a screen in a locale, and wait until it shows its contents. */
export async function openScreen(page: Page, screen: GateScreen, locale?: string): Promise<void> {
  await screen.mock(page);
  /* The locale goes into the query, before a fragment (for example `/link#token=...`). */
  const [path = '', fragment] = screen.path.split('#', 2);
  const separator = path.includes('?') ? '&' : '?';
  const withLocale = locale ? `${path}${separator}locale=${locale}` : path;
  await page.goto(fragment === undefined ? withLocale : `${withLocale}#${fragment}`);
  await expect(page.locator('h1').first()).toBeVisible();
  await expect(page.locator('[role="status"]:has-text("loads")')).toHaveCount(0);
  if (screen.ready) {
    await screen.ready(page);
  } else {
    await expect(page.locator('.oathid-card').first()).toBeVisible();
  }
}

/** Add the gate tests of each screen. */
export function describeScreenGates(title: string, screens: GateScreen[]): void {
  test.describe(`${title}: gates`, () => {
    for (const screen of screens) {
      test(`${screen.name}: no axe violations in the light mode`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'light' });
        await openScreen(page, screen);
        await expectNoAxeViolations(page);
      });

      test(`${screen.name}: no axe violations in the dark mode`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'dark' });
        await openScreen(page, screen);
        await expectNoAxeViolations(page);
      });

      test(`${screen.name}: no axe violations in the forced-colors mode`, async ({ page }) => {
        await emulateForcedColors(page);
        await openScreen(page, screen);
        await expectNoAxeViolations(page);
      });

      test(`${screen.name}: ar-XB is right to left, with no overflow and no axe violations`, async ({ page }) => {
        await openScreen(page, screen, 'ar-XB');
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
        await expectNoHorizontalOverflow(page);
        await expectNoAxeViolations(page);
      });

      test(`${screen.name}: ar-XB at 320 px has no horizontal overflow`, async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 640 });
        await openScreen(page, screen, 'ar-XB');
        await expectNoHorizontalOverflow(page);
      });

      test(`${screen.name}: en-XA transforms each text`, async ({ page }) => {
        await openScreen(page, screen, 'en-XA');
        await expect(page.locator('html')).toHaveAttribute('lang', 'en-XA');
        await expectAllTextTransformed(page);
      });
    }
  });
}
