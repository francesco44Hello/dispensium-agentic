import { test, expect } from './fixtures';
import { signUp } from './helpers';

test.use({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true });

test('suggests products while typing without any request, and a tap adds one', async ({ page }) => {
  await signUp(page);
  const box = page.getByRole('combobox');
  await box.tap();

  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await box.pressSequentially('cipo', { delay: 40 });
  const list = page.getByRole('listbox', { name: 'Suggestions' });
  await expect(list.getByRole('option')).toHaveText(['Cipolla', 'Cipolle', 'Erba cipollina']);
  expect(requests).toEqual([]);

  // Opens above the box and stays on screen.
  const area = (await list.boundingBox())!;
  expect(area.y).toBeGreaterThan(0);
  expect(area.y + area.height).toBeLessThan((await box.boundingBox())!.y);

  await list.getByRole('option', { name: 'Cipolle' }).tap();
  await expect(page.getByRole('checkbox', { name: 'Cipolle' })).toBeVisible();
  await expect(box).toHaveValue('');
  await expect(box).toBeFocused();
  await expect(list).toHaveCount(0);
});
