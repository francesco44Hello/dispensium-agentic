import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { PASSWORD, addItem, logOut, signUp, visibleForm } from './helpers';

const groupHeadings = (page: Page) => page.locator('main section section > h2').allTextContents();

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Customize your list' });

async function openCustomize(page: Page) {
  await page.getByRole('button', { name: 'Customize list' }).click();
  await expect(sheet(page)).toBeVisible();
}

test('a saved category order reorders the list and survives logging out and back in', async ({ page }) => {
  const email = await signUp(page);
  await addItem(page, 'apple');
  await addItem(page, 'Whole milk');
  await addItem(page, 'Pane');
  expect(await groupHeadings(page)).toEqual(['fruits', 'dairy', 'bakery']);

  await openCustomize(page);
  await sheet(page).getByRole('button', { name: 'Move dairy up' }).click();
  await sheet(page).getByRole('button', { name: 'Move dairy up' }).click();
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect.poll(() => groupHeadings(page)).toEqual(['dairy', 'fruits', 'bakery']);

  // Client-side hop: a reload would clear the in-memory mock backend.
  await logOut(page);
  await page.getByRole('link', { name: 'Log in' }).first().click();
  await visibleForm(page).getByLabel('Email').fill(email);
  await visibleForm(page).getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('checkbox', { name: 'Pane' })).toBeVisible();
  await expect.poll(() => groupHeadings(page)).toEqual(['dairy', 'fruits', 'bakery']);

  await openCustomize(page);
  await sheet(page).getByRole('button', { name: 'Reset to default order' }).click();
  await page.keyboard.press('Escape');
  await expect.poll(() => groupHeadings(page)).toEqual(['fruits', 'dairy', 'bakery']);
});

test('dragging a category by its handle moves it', async ({ page }) => {
  await signUp(page);
  await openCustomize(page);
  const rows = sheet(page).getByRole('listitem');
  const handle = sheet(page).getByRole('button', { name: 'Drag fruits' });
  const target = await rows.nth(2).boundingBox();
  const start = await handle.boundingBox();
  expect(start && target).toBeTruthy();

  await page.mouse.move(start!.x + start!.width / 2, start!.y + start!.height / 2);
  await page.mouse.down();
  await page.mouse.move(start!.x + start!.width / 2, target!.y + target!.height * 0.75, { steps: 8 });
  await page.mouse.up();

  await expect(rows.nth(2)).toContainText('fruits');
  await expect(rows.nth(0)).toContainText('vegetables');
});

test('keyboard users keep focus on the arrow after moving a category', async ({ page }) => {
  await signUp(page);
  await openCustomize(page);
  await sheet(page).getByRole('button', { name: 'Move dairy up' }).focus();
  await page.keyboard.press('Enter');
  await expect(sheet(page).getByRole('listitem').nth(1)).toContainText('dairy');
  await expect(sheet(page).getByRole('button', { name: 'Move dairy up' })).toBeFocused();

  await sheet(page).getByRole('button', { name: 'Move dairy down' }).focus();
  await page.keyboard.press('Enter');
  await expect(sheet(page).getByRole('listitem').nth(2)).toContainText('dairy');
  await expect(sheet(page).getByRole('button', { name: 'Move dairy down' })).toBeFocused();
});
