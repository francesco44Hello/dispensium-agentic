import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { addItem, signUp } from './helpers';

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Customize your list' });

test('creates a shop, assigns a category and shows the list by shop', async ({ page }) => {
  await signUp(page);
  await addItem(page, 'Whole milk');
  await addItem(page, 'Pane');
  await addItem(page, 'Detersivo piatti');
  await expect(page.getByRole('group', { name: 'Group the list' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Customize list' }).click();
  await sheet(page).getByRole('tab', { name: 'Shops' }).click();
  await sheet(page).getByPlaceholder('Add a shop (e.g., Conad)').fill('Conad');
  await sheet(page).getByRole('button', { name: 'Add shop' }).click();
  await expect(sheet(page).getByRole('region', { name: 'Conad' })).toBeVisible();

  await sheet(page).getByRole('region', { name: 'Any shop' }).getByRole('button', { name: 'dairy' }).click();
  await sheet(page).getByRole('menu', { name: 'Move dairy to' }).getByRole('menuitemradio', { name: 'Conad' }).click();
  await expect(sheet(page).getByRole('region', { name: 'Conad' }).getByRole('button', { name: 'dairy' })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'By shop' }).click();
  const banners = page.getByRole('heading', { name: /items?$/ });
  await expect(banners).toHaveText(['Conad1 item', 'Any shop2 items']);
  await expect(page.getByRole('checkbox', { name: 'Whole milk' })).toBeVisible();

  // Deleting the shop keeps every item and falls back to the plain list.
  await page.getByRole('button', { name: 'Customize list' }).click();
  await sheet(page).getByRole('tab', { name: 'Shops' }).click();
  await sheet(page).getByRole('button', { name: 'Delete Conad' }).click();
  await expect(sheet(page).getByRole('region', { name: 'Conad' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', { name: 'Group the list' })).toHaveCount(0);
  for (const name of ['Whole milk', 'Pane', 'Detersivo piatti']) {
    await expect(page.getByRole('checkbox', { name })).toBeVisible();
  }
});
