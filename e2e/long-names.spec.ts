import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { addItem, signUp } from './helpers';

// Content wider than the screen makes a phone browser enlarge the page, and the fixed bottom bar drops out of view.
// Only mobile emulation does this, so these tests need isMobile.
test.use({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true });

const LONG = 'Supercalifragilisticexpialidociousunobtainiumlong';

async function expectBarOnScreen(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const bar = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
  expect(bar!.y + bar!.height).toBeLessThanOrEqual(700);
}

test('a long item name wraps and the bottom bar stays on screen', async ({ page }) => {
  await signUp(page);
  await addItem(page, LONG);
  await expectBarOnScreen(page);

  await page.getByText(LONG).click();
  await expect(page.getByRole('checkbox', { name: LONG })).toBeChecked();
  await expectBarOnScreen(page);
});

test('long words in a recipe wrap and the bottom bar stays on screen', async ({ page }) => {
  await signUp(page);
  await page.getByRole('link', { name: 'Recipes', exact: true }).click();
  await page.getByRole('button', { name: 'Add recipe' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Recipe title').fill(LONG);
  await sheet.getByLabel('Category').selectOption('Lunch');
  await sheet.getByLabel('Ingredient 1').fill(LONG);
  await sheet.getByLabel('Step 1').fill(LONG);
  await sheet.getByRole('button', { name: 'Save recipe' }).click();
  await page.getByRole('listitem').filter({ hasText: LONG }).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/recipes\/.+/);
  await expect(page.getByRole('heading', { name: LONG })).toBeVisible();
  await expectBarOnScreen(page);
});
