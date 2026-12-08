import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { addItem, signUp } from './helpers';

// The category section (heading + items) that holds an item.
const groupOf = (page: Page, category: string) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: category, exact: true }) }).last();

test('files a misspelt item and an Italian plural in the right category', async ({ page }) => {
  await signUp(page);
  await addItem(page, 'potate');
  await addItem(page, 'albicocche');
  await expect(groupOf(page, 'vegetables').getByRole('checkbox', { name: 'potate' })).toBeVisible();
  await expect(groupOf(page, 'fruits').getByRole('checkbox', { name: 'albicocche' })).toBeVisible();
});

test('moves an item out of Other, remembers it, and files the next one there', async ({ page }) => {
  await signUp(page);
  await addItem(page, 'Fairy');
  await expect(groupOf(page, 'other').getByRole('checkbox', { name: 'Fairy' })).toBeVisible();

  await page.getByRole('button', { name: 'Choose a category for Fairy' }).click();
  const sheet = page.getByRole('dialog', { name: 'Where does Fairy go?' });
  await expect(sheet.getByRole('checkbox', { name: /Remember for the household/ })).toBeChecked();
  await sheet.getByRole('button', { name: /^household/ }).click();

  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Fairy now goes to household');
  await expect(groupOf(page, 'household').getByRole('checkbox', { name: 'Fairy' })).toBeVisible();

  await addItem(page, 'Fairy limone');
  await expect(groupOf(page, 'household').getByRole('checkbox', { name: 'Fairy limone' })).toBeVisible();
});

test('Undo puts a moved item back', async ({ page }) => {
  await signUp(page);
  await addItem(page, 'Latte');
  await page.getByRole('button', { name: 'Move Latte to another category' }).click();
  await page.getByRole('dialog', { name: 'Where does Latte go?' }).getByRole('button', { name: /^drinks/ }).click();
  await expect(groupOf(page, 'drinks').getByRole('checkbox', { name: 'Latte' })).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(groupOf(page, 'dairy').getByRole('checkbox', { name: 'Latte' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('opens and closes the sheet from the keyboard', async ({ page }) => {
  await signUp(page);
  await addItem(page, 'Unobtainium');
  const choose = page.getByRole('button', { name: 'Choose a category for Unobtainium' });
  await choose.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Where does Unobtainium go?' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(choose).toBeFocused();
});

test('moves an item from the Any shop tab into a shop', async ({ page }) => {
  await signUp(page);
  await addItem(page, 'Whole milk');
  await addItem(page, 'Fairy');

  await page.getByRole('button', { name: 'Customize list' }).click();
  const customize = page.getByRole('dialog', { name: 'Customize your list' });
  await customize.getByRole('tab', { name: 'Shops' }).click();
  await customize.getByPlaceholder('Add a shop (e.g., Conad)').fill('Casa del Detersivo');
  await customize.getByRole('button', { name: 'Add shop' }).click();
  await customize.getByRole('region', { name: 'Any shop' }).getByRole('button', { name: 'household' }).click();
  await customize
    .getByRole('menu', { name: 'Move household to' })
    .getByRole('menuitemradio', { name: 'Casa del Detersivo' })
    .click();
  await customize.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'By shop' }).click();
  await page.getByRole('tab', { name: /^Any shop/ }).click();
  await page.getByRole('button', { name: 'Choose a category for Fairy' }).click();
  const sheet = page.getByRole('dialog', { name: 'Where does Fairy go?' });
  await expect(sheet.getByRole('button', { name: /^household/ })).toContainText('Casa del Detersivo');
  await sheet.getByRole('button', { name: /^household/ }).click();

  await page.getByRole('tab', { name: /^Casa del Detersivo/ }).click();
  await expect(page.getByRole('checkbox', { name: 'Fairy' })).toBeVisible();
});
