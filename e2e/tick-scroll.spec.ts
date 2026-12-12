import { test, expect } from './fixtures';
import { addItem, signUp } from './helpers';

test.use({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true });

test('ticking or unticking an item in a long list never scrolls the page', async ({ page }) => {
  await signUp(page);
  for (const name of ['Latte', 'Burro', 'Mele', 'Limoni', 'Patate', 'Zucchine', 'Pasta', 'Riso', 'Pane', 'Pollo', 'Sapone', 'Spugna']) {
    await addItem(page, name);
  }
  const scrollY = () => page.evaluate(() => Math.round(window.scrollY));
  // Waits for the moved row to take focus back, which is what used to drag the page along.
  const settled = (name: string) => expect(page.getByRole('checkbox', { name })).toBeFocused();

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByText('Latte', { exact: true }).tap();
  await expect(page.getByRole('region', { name: 'In the basket · 1' })).toBeVisible();
  await settled('Latte');
  expect(await scrollY()).toBe(0);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const before = await scrollY();
  expect(before).toBeGreaterThan(200);
  await page.getByRole('checkbox', { name: 'Latte' }).tap();
  await expect(page.getByRole('region', { name: /In the basket/ })).toHaveCount(0);
  await settled('Latte');
  // The page gets shorter when the basket empties, so it may end at its new bottom, never back up at the item.
  const bottom = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  expect(await scrollY()).toBeGreaterThanOrEqual(Math.min(before, bottom) - 1);
});
