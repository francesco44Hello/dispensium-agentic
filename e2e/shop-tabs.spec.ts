import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { addItem, signUp } from './helpers';

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Customize your list' });
const chips = (page: Page) => page.getByRole('tablist', { name: 'Shops' });

async function addShopWith(page: Page, shop: string, category: string) {
  await sheet(page).getByPlaceholder('Add a shop (e.g., Conad)').fill(shop);
  await sheet(page).getByRole('button', { name: 'Add shop' }).click();
  await expect(sheet(page).getByRole('region', { name: shop })).toBeVisible();
  await sheet(page).getByRole('region', { name: 'Any shop' }).getByRole('button', { name: category }).click();
  await sheet(page).getByRole('menu', { name: `Move ${category} to` }).getByRole('menuitemradio', { name: shop }).click();
  await expect(sheet(page).getByRole('region', { name: shop }).getByRole('button', { name: category })).toBeVisible();
}

test('shows one shop at a time, moves on with Next, and remembers the shop', async ({ page }) => {
  await signUp(page);
  for (const name of ['Whole milk', 'Yogurt', 'Detersivo piatti', 'Pane']) await addItem(page, name);

  await page.getByRole('button', { name: 'Customize list' }).click();
  await sheet(page).getByRole('tab', { name: 'Shops' }).click();
  await addShopWith(page, 'Conad', 'dairy');
  await addShopWith(page, 'Casa del Detersivo', 'household');
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'By shop' }).click();

  await expect(chips(page).getByRole('tab')).toHaveText(['All4', 'Conad2', 'Casa del Detersivo1', 'Any shop1']);

  await chips(page).getByRole('tab', { name: /^Casa del Detersivo/ }).click();
  await expect(page.getByRole('checkbox', { name: 'Detersivo piatti' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Whole milk' })).toHaveCount(0);

  await page.getByText('Detersivo piatti').click();
  await expect(chips(page).getByRole('tab', { name: /^Casa del Detersivo/ })).toHaveText('Casa del Detersivo✓');

  await page.getByRole('button', { name: 'Next: Any shop · 1 left' }).click();
  await expect(page.getByRole('checkbox', { name: 'Pane' })).toBeVisible();

  // A new item for another shop says where it went.
  await page.getByPlaceholder(/add a grocery item/i).fill('Mozzarella');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('status')).toHaveText('Added to Conad');

  // Switching views and back keeps the chosen shop.
  await page.getByRole('button', { name: 'By category' }).click();
  await page.getByRole('button', { name: 'By shop' }).click();
  await expect(chips(page).getByRole('tab', { name: /^Any shop/ })).toHaveAttribute('aria-selected', 'true');
});
