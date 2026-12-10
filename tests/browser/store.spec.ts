import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import mongoose from 'mongoose';
import { config } from '../../backend/src/config.ts';
import { User, Session } from '../../backend/src/models.ts';

test.beforeEach(({ page }) => {
  page.on('pageerror', error => console.error(error.message));
  page.on('requestfailed', request => console.error(request.failure()?.errorText, request.url()));
});

test('desktop catalog, keyboard search, image gallery and guest cart', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Good things for real life.' })).toBeVisible();
  const hero = page.getByRole('img', { name: 'A collection of home and everyday essentials' });
  await expect.poll(() => hero.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(500);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([]);
  const search = page.getByRole('searchbox').or(page.getByRole('textbox', { name: 'Search products' }));
  await search.focus();
  await search.fill('headph');
  await expect(page.getByRole('list', { name: 'Search suggestions' })).toBeVisible();
  await search.press('Escape');
  await expect(page.getByRole('list', { name: 'Search suggestions' })).toHaveCount(0);
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: /Results for/ })).toBeVisible();
  await page.getByRole('link', { name: 'Studio Wireless Headphones Classic', exact: true }).last().click();
  await expect(page.getByText('in stock', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Zoom product image' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add to Cart' }).click();
  await page.getByRole('link', { name: 'Shopping bag, 1 items' }).click();
  await expect(page.getByRole('heading', { name: 'Shopping bag' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Studio Wireless Headphones Classic' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove Studio Wireless Headphones Classic' }).click();
  await expect(page.getByRole('heading', { name: 'Your bag is empty' })).toBeVisible();
});

test('mobile filters, shopper signup, wishlist and checkout review', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = 'browser-test-' + crypto.randomUUID() + '@example.com';
  try {
    await page.goto('/catalog');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.getByRole('button', { name: 'Filters' }).click();
    await page.getByLabel('Category', { exact: true }).selectOption('Fashion');
    await expect(page).toHaveURL(/category=Fashion/);
    await page.goto('/signup');
    await page.getByLabel('Name', { exact: true }).fill('Demo Shopper');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('browser-test-password');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
    await page.goto('/products/tee-classic');
    await page.getByRole('button', { name: 'Save to wishlist' }).click();
    await page.getByRole('link', { name: 'Wishlist', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Everyday Cotton Tee Classic' }).last()).toBeVisible();
    await page.getByRole('link', { name: 'Everyday Cotton Tee Classic' }).last().click();
    await page.getByRole('button', { name: 'Buy Now' }).click();
    await page.getByLabel('Full name').fill('Demo Shopper');
    await page.getByLabel('Mobile number').fill('9876543210');
    await page.getByLabel('Street address').fill('12 Sample Road');
    await page.getByLabel('City').fill('New Delhi');
    await page.getByLabel('State').fill('Delhi');
    await page.getByLabel('PIN code').fill('110001');
    await page.getByRole('button', { name: 'Review order' }).click();
    await expect(page.getByRole('button', { name: /Pay ₹/ })).toBeVisible();
  } finally {
    await mongoose.connect(config.uri, { dbName: process.env.MONGODB_DB || 'mca_shop' });
    const fixture = await User.findOneAndDelete({ email, role: 'shopper' });
    if (fixture) await Session.deleteMany({ user: fixture.id });
    await mongoose.disconnect();
  }
});

test('separate Admin login opens dashboard and inventory', async ({ page }) => {
  test.skip(!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD, 'Bootstrap the local Admin before running this test.');
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(process.env.ADMIN_EMAIL!);
  await page.getByLabel('Password', { exact: true }).fill(process.env.ADMIN_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Store dashboard' })).toBeVisible();
  await expect(page.getByText('Captured sales')).toBeVisible();
  await page.getByRole('button', { name: 'Products' }).click();
  await page.getByRole('textbox', { name: 'Find products' }).fill('cotton tee');
  await expect(page.getByRole('row').filter({ hasText: 'Everyday Cotton Tee Classic' })).toBeVisible();
});
