import { test, expect } from './fixtures';
import { addItem, alertOf, signUp } from './helpers';

test('adds items grouped by category', async ({ page }) => {
  await signUp(page);
  await expect(page.getByText('Your list is empty.')).toBeVisible();
  await addItem(page, 'Whole milk');
  await addItem(page, 'Olio');
  await expect(page.getByRole('heading', { name: /dairy/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /pantry/i })).toBeVisible();
});

test('a ticked item is struck through and moves into the basket, and Clear removes it', async ({ page }) => {
  await signUp(page);
  await addItem(page, 'Cacao');
  await addItem(page, 'Olio');
  await expect(page.getByRole('region', { name: /In the basket/ })).toHaveCount(0);

  await page.getByText('Olio').click();
  const basket = page.getByRole('region', { name: 'In the basket · 1' });
  await expect(basket.getByText('Olio')).toHaveCSS('text-decoration-line', 'line-through');

  await basket.getByRole('button', { name: 'Clear the basket' }).click();
  await expect(page.getByRole('checkbox', { name: 'Olio' })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Cacao' })).toBeVisible();
  await expect(page.getByRole('region', { name: /In the basket/ })).toHaveCount(0);
});

test('the add bar sits 12px above the bottom nav and has its shape', async ({ page }) => {
  await signUp(page);
  const form = page.getByRole('form', { name: 'Add to the list' });
  const bar = await form.boundingBox();
  const nav = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
  expect(bar && nav).toBeTruthy();
  expect(Math.abs(nav!.y - (bar!.y + bar!.height) - 12)).toBeLessThanOrEqual(1);
  expect(Math.abs(bar!.height - nav!.height)).toBeLessThanOrEqual(1);
  await expect(form).toHaveCSS('border-top-left-radius', '34px');
  await expect(form.getByRole('button', { name: 'Add item' })).toHaveCSS('border-top-left-radius', '50%');
});

test('the last item stays above the add bar when the list is long', async ({ page }) => {
  test.setTimeout(120_000);
  await signUp(page);
  const names = Array.from({ length: 14 }, (_, i) => `Item ${i + 1}`);
  for (const name of names) await addItem(page, name);
  await page.getByText('Item 1', { exact: true }).click();
  await expect(page.getByRole('region', { name: 'In the basket · 1' })).toBeVisible();

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = await page.getByRole('checkbox', { name: 'Item 1', exact: true }).boundingBox();
  const bar = await page.getByRole('form', { name: 'Add to the list' }).boundingBox();
  expect(last && bar).toBeTruthy();
  expect(last!.y + last!.height).toBeLessThanOrEqual(bar!.y);
});

test('a ticked box is filled legacy green with a dark tick', async ({ page }) => {
  await signUp(page);
  await addItem(page, 'Cacao');
  const box = page.getByRole('checkbox', { name: 'Cacao' });
  await page.getByText('Cacao').click();
  await expect(box).toBeChecked();
  await expect(box).toHaveCSS('background-color', 'rgb(163, 220, 154)');
  // Legacy: a ticked box's border is the same green as its fill.
  await expect(box).toHaveCSS('border-top-color', 'rgb(163, 220, 154)');
});

test('Clear is legacy green', async ({ page }) => {
  await signUp(page);
  await addItem(page, 'Cacao');
  await page.getByText('Cacao').click();
  await expect(page.getByRole('button', { name: 'Clear the basket' })).toHaveCSS('background-color', 'rgb(163, 220, 154)');
});

test('blocked characters are rejected with a validation message', async ({ page }) => {
  await signUp(page);
  await page.getByPlaceholder(/add a grocery item/i).fill('<>{}');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(alertOf(page)).toContainText('valid item name');
});
