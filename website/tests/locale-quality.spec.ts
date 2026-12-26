import { test, expect } from '@playwright/test';

import {
  LOCALE_INFO,
  SITE_STRINGS,
  SUPPORTED_LOCALES,
  type SiteLocale,
} from '../src/site/i18n.ts';
import { SEARCH_MESSAGE_OVERRIDES } from '../src/site/search-locales.ts';

const query = '?ref=manual&tag=C%2B%2B&tag=xec';
const hash = '#choose-an-entry-point';
const prefix = (code: SiteLocale) => (code === 'en' ? '' : `/${code}`);
const intro = (code: SiteLocale) => `${prefix(code)}/docs/introduction`;

async function expectTranslation(page: import('@playwright/test').Page, code: SiteLocale) {
  await expect(page).toHaveURL(
    (url) => url.pathname.replace(/\/$/, '') === intro(code) && url.search === query && url.hash === hash
  );
  await expect(page.locator('html')).toHaveAttribute('lang', code);
  await expect(page.locator(hash)).toBeInViewport();
  if (code !== 'en') {
    await expect(page.locator('nav[aria-label="Table of contents"]')).toHaveCount(0);
  }
}

test('keyboard locale switching preserves the live section and query across all 16 languages', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${intro('en')}/${query}`);
  for (const [i, code] of SUPPORTED_LOCALES.entries()) {
    const next = SUPPORTED_LOCALES[(i + 1) % SUPPORTED_LOCALES.length]!;
    const strings = SITE_STRINGS[code];
    const info = LOCALE_INFO[code];
    const nextInfo = LOCALE_INFO[next];
    const trigger = page.getByRole('button', { name: `${strings.localeAria}: ${info.shortLabel}`, exact: true });
    await expect(trigger).toBeEnabled();
    if (i === 0) {
      await page.evaluate((anchor) => {
        window.location.hash = anchor;
      }, hash);
    }
    await trigger.press('Enter');
    const menu = page.getByRole('menu', { name: strings.localeAria, exact: true });
    await expect(menu.getByRole('menuitem')).toHaveCount(SUPPORTED_LOCALES.length);
    await expect(menu.locator('[aria-current="page"]')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    const target = menu.getByRole('menuitem', {
      name: `${nextInfo.nativeName} (${nextInfo.shortLabel})`,
      exact: true,
    });
    await expect(target).toBeFocused();
    await expect(target).toHaveAttribute('lang', next);
    await expect(target).toHaveAttribute('hreflang', nextInfo.hrefLang);
    await page.keyboard.press('Enter');
    await expectTranslation(page, next);
  }
});

for (const [i, code] of SUPPORTED_LOCALES.entries()) {
  test(`mobile navigation, theme menu, and language links in ${code}`, async ({ page }) => {
    const strings = SITE_STRINGS[code];
    const next = SUPPORTED_LOCALES[(i + 1) % SUPPORTED_LOCALES.length]!;
    const nextInfo = LOCALE_INFO[next];

    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto(`${intro(code)}/${query}${hash}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

    const theme = page.getByRole('button', { name: new RegExp(`^${strings.themeLabel}: `) });
    await theme.click();
    const themeMenu = page.getByRole('menu', { name: strings.themeLabel, exact: true });
    await expect(themeMenu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(themeMenu).toBeHidden();

    await page.getByRole('button', { name: strings.browseDocs, exact: true }).click();
    const docDrawer = page.getByRole('dialog', { name: strings.manualTitle, exact: true });
    await expect(docDrawer.locator(`a[href="${prefix(code)}/docs/introduction/installation/"]`)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(docDrawer).toBeHidden();

    await page.getByRole('button', { name: strings.openNav, exact: true }).click();
    const navDrawer = page.getByRole('dialog', { name: strings.mobileNavTitle, exact: true });
    await expect(navDrawer.locator('a[hreflang]')).toHaveCount(SUPPORTED_LOCALES.length - 1);
    const target = navDrawer.getByRole('link', {
      name: `${nextInfo.nativeName} (${nextInfo.shortLabel})`,
      exact: true,
    });
    await expect(target).toHaveAttribute('lang', next);
    await expect(target).toHaveAttribute('hreflang', nextInfo.hrefLang);
    await target.click();
    await expectTranslation(page, next);
  });
}

test.describe('language navigation without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const width of [320, 1440]) {
    test(`native links switch between translated documents at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${intro('uk')}/`);
      const nav = page.getByRole('navigation', { name: SITE_STRINGS.uk.localeAria, exact: true });
      await expect(nav.getByRole('link')).toHaveCount(SUPPORTED_LOCALES.length);
      await expect(nav.locator('[aria-current="page"]')).toHaveText('Українська');
      for (const code of SUPPORTED_LOCALES) {
        const info = LOCALE_INFO[code];
        const link = nav.getByRole('link', { name: info.nativeName, exact: true });
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('lang', code);
        if (code === 'uk') {
          await expect(link).toHaveAttribute('aria-current', 'page');
          await expect(link).toHaveAttribute('aria-disabled', 'true');
          await expect(link).not.toHaveAttribute('href');
        } else {
          await expect(link).not.toHaveAttribute('aria-current');
          await expect(link).toHaveAttribute('hreflang', info.hrefLang);
          await expect(link).toHaveAttribute('href', `${intro(code)}/`);
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await nav.getByRole('link', { name: '日本語', exact: true }).click();
      await expect(page).toHaveURL(/\/ja\/docs\/introduction\/?$/);
      await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    });
  }
});

for (const [locale, searchTerm] of [
  ['ru', 'Pipeline'],
  ['ja', 'パイプライン'],
  ['zh', '流水线'],
  ['pt-br', 'Pipeline'],
  ['ko', '파이프라인'],
  ['de', 'Pipeline'],
] as const) {
  test(`localized homepage and local Pagefind search work in ${locale}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`/${locale}/`);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('.home h1')).toBeVisible();

    await page.goto(`/${locale}/search/?q=${encodeURIComponent(searchTerm)}`);
    const queryLabel = SEARCH_MESSAGE_OVERRIDES[locale]?.query;
    const searchbox = queryLabel ? page.getByRole('searchbox', { name: queryLabel }) : page.getByRole('searchbox');
    await expect(searchbox).toHaveValue(searchTerm);
    await expect(page.locator('.lumen-search-result-link').first()).toBeVisible();
    const firstHref = await page.locator('.lumen-search-result-link').first().getAttribute('href');
    expect(firstHref).toMatch(new RegExp(`^/${locale}/`));
    expect(errors).toEqual([]);
  });
}
