import { test, expect } from '@playwright/test';

import cliPackage from '../../apps/xec/package.json' with { type: 'json' };
import corePackage from '../../packages/core/package.json' with { type: 'json' };

test.describe('Published Xec version', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 760 } });

  test('the server-rendered release and CLI install command agree', async ({ page }) => {
    expect(cliPackage.version).toBe(corePackage.version);
    await page.goto('/');
    const release = page.locator('a.release');
    await expect(release).toBeVisible();
    await expect(release).toHaveAccessibleName(`Xec ${corePackage.version}`);
    await expect(release).toHaveAttribute('href', `https://github.com/xec-sh/xec/releases/tag/v${corePackage.version}`);
    await expect(page.locator('.install-command code')).toHaveText(
      `npm i -D -E @xec-sh/cli@${cliPackage.version} --registry=https://registry.omnitron.dev/`
    );
    await expect(page.getByRole('link', { name: 'Security & privacy', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});

test('homepage is a real, keyboard-operable execution reference', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  const home = page.getByRole('link', { name: 'Xec home', exact: true });
  await expect(home).toHaveText('xec.');
  await expect(home).toHaveAttribute('href', '/');
  await expect(home.locator('img, svg')).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(home).toBeFocused();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Make the work flow.');
  await expect(page.getByRole('heading', { name: 'Make the work flow.' })).toBeVisible();
  for (const [name, source] of [
    ['Local', 'git rev-parse'],
    ['SSH', 'build.example.com'],
    ['Docker', "image: 'node:24'"],
    ['Kubernetes', "namespace: 'staging'"],
    ['Pipeline', "Pipeline.create('verify')"],
    ['Terminal UI', 'isCancel(target)'],
  ]) {
    await page.getByRole('tab', { name, exact: true }).click();
    await expect(page.getByRole('tabpanel')).toContainText(source);
    await expect(page.getByRole('tabpanel').getByRole('button')).toHaveCount(1);
  }
  await page.getByRole('tab', { name: 'Local', exact: true }).click();
  await page.getByRole('tab', { name: 'Local', exact: true }).press('ArrowRight');
  await page.getByRole('tab', { name: 'SSH', exact: true }).press('Enter');
  await expect(page.getByRole('tabpanel')).toContainText('build.example.com');
  await page.getByRole('button', { name: 'Copy example', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Example copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("import { $ } from '@xec-sh/core'");
  expect(errors).toEqual([]);
});

for (const path of ['/', '/docs/introduction/', '/ru/docs/introduction/']) {
  test(`the active header link preserves the document and reading position on ${path}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(path + '?ref=guide' + (path === '/' ? '#workflow-title' : '#choose-an-entry-point'));
    const current = page.locator('.site-header a[aria-current="page"]');
    await expect(current).toHaveAttribute('href', path);
    await page.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo({ top: 560, behavior: 'instant' });
    });
    const position = () => page.evaluate(() => [location.href, performance.timeOrigin, history.length, window.scrollY]);
    const before = await position();
    expect(before[3]).toBeGreaterThan(0);
    const requests: string[] = [];
    page.on('request', (request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) requests.push(request.url());
    });
    await current.click();
    await current.press('Enter');
    expect(requests).toEqual([]);
    expect(await position()).toEqual(before);
  });
}

test('returning focus to the mobile header keeps the article in place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/docs/introduction/');
  const trigger = page.getByRole('button', { name: 'Color theme: system' });
  await expect(trigger).toBeVisible();
  const y = await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: 720, behavior: 'instant' });
    return window.scrollY;
  });
  expect(y).toBeGreaterThan(0);
  await trigger.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
});

for (const theme of ['light', 'dark', 'no-js'] as const) {
  test.describe(`streamed document in ${theme} mode`, () => {
    test.use({ javaScriptEnabled: theme !== 'no-js', colorScheme: theme === 'dark' ? 'dark' : 'light' });

    test('the shell matches the canvas even when only the header has arrived', async ({ page }) => {
      const path = '/docs/introduction/installation/';
      await page.route(
        path,
        async (route) => {
          const response = await route.fetch();
          const html = await response.text();
          const boundary = html.indexOf('</header>');
          expect(boundary).toBeGreaterThan(0);
          await route.fulfill({ response, body: html.slice(0, boundary + '</header>'.length) });
        },
        { times: 1 }
      );
      await page.goto(path);
      await expect(page.locator('.site-header')).toBeVisible();
      await expect(page.locator('#main-content')).toHaveCount(0);
      const color = theme === 'dark' ? 'rgb(16, 17, 22)' : 'rgb(250, 250, 247)';
      for (const selector of ['html', 'body', 'body > .lumen-shell', '.xec-site']) {
        await expect(page.locator(selector)).toHaveCSS('background-color', color);
      }
      await expect(page.locator('head link[rel="expect"][blocking="render"]')).toHaveAttribute(
        'href',
        '#xec-main-start'
      );
      await page.reload();
      await expect(page.locator('#main-content > #xec-main-start')).toHaveCount(1);
      await expect(page.locator('.lumen-doc h1')).toBeVisible();
    });
  });
}

test('theme is persistent and system mode follows the OS', async ({ page }) => {
  const icon = (scheme: string) => page.locator(`[data-theme-icon="${scheme}"]`);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', 'light');
  await expect(icon('light')).toBeVisible();
  await page.getByRole('button', { name: 'Color theme: system' }).click();
  await expect(page.getByRole('menuitemradio', { name: 'System' })).toBeChecked();
  await page.getByRole('menuitemradio', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', 'dark');

  // The saved scheme must reach the root before a blocking stylesheet can delay it.
  let unblockStyles!: () => void;
  const styles = new Promise<void>((resolve) => {
    unblockStyles = resolve;
  });
  const cssRequest = page.waitForRequest((request) => request.resourceType() === 'stylesheet');
  await page.route('**/*.css', async (route) => {
    await styles;
    await route.continue();
  });

  // Hold the client separately so the server-rendered header can be checked.
  let resume!: () => void;
  const paused = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route('**/assets/*.js', async (route) => {
    await paused;
    await route.continue();
  });
  try {
    await Promise.all([page.reload({ waitUntil: 'commit' }), cssRequest]);
    await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', 'dark');
    unblockStyles();
    await expect(page.getByRole('button', { name: 'Color theme', exact: true })).toBeDisabled();
    await expect(icon('dark')).toBeVisible();
    await expect(icon('light')).toBeHidden();
  } finally {
    unblockStyles();
    resume();
    await page.unrouteAll({ behavior: 'wait' });
  }
  await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', 'dark');
  await page.getByRole('button', { name: 'Color theme: dark' }).click();
  await expect(page.getByRole('menuitemradio', { name: 'Dark' })).toBeChecked();
  await expect(icon('dark')).toBeVisible();
  await page.getByRole('menuitemradio', { name: 'System', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', 'light');
  await expect(icon('light')).toBeVisible();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', 'dark');
  await expect(icon('dark')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Color theme: system' })).toBeVisible();
});

test('search loads the generated local index and restores focus on Escape', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Search documentation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Search documentation' });
  await expect(dialog).toHaveCSS('opacity', '1');
  const bounds = await dialog.boundingBox();
  await page.getByRole('searchbox', { name: 'Search query' }).fill('"zznonexistentsearchtermzz"');
  await expect(dialog).toContainText('No results found');
  expect(Math.abs((await dialog.boundingBox())!.height - bounds!.height)).toBeLessThan(1.5);
  await page.getByRole('searchbox', { name: 'Search query' }).fill('Pipeline');
  await expect(page.locator('.lumen-search-result-link').first()).toBeVisible();
  expect(Math.abs((await dialog.boundingBox())!.height - bounds!.height)).toBeLessThan(1.5);
  await expect(page.getByRole('list', { name: 'Search results', exact: true })).toContainText(/Pipeline/i);
  await page.getByRole('searchbox', { name: 'Search query' }).press('Escape');
  await expect(page.getByRole('searchbox', { name: 'Search query' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Search documentation' })).toBeFocused();
});

test('published search URLs open the shared search with their query', async ({ page }) => {
  await page.goto('/search?q=Pipeline');
  await expect(page.getByRole('searchbox', { name: 'Search query' })).toHaveValue('Pipeline');
  await expect(page.locator('.lumen-search-result-link').first()).toBeVisible();
  await expect(page.getByRole('list', { name: 'Search results', exact: true })).toContainText(/Pipeline/i);
  await page.getByRole('searchbox', { name: 'Search query' }).press('Escape');
  await expect(page.getByRole('searchbox', { name: 'Search query' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Search Xec documentation');
});

for (const prefix of ['', '/ru']) {
  test(`native document fonts stay stable during delayed startup and section changes (${prefix || 'en'})`, async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Platform font inspection uses Chromium DevTools.');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const selectors = [
      '.brand',
      '.main-navigation a',
      '.search-trigger-label',
      '#xec-manual a[aria-current]',
      '.lumen-doc h1',
      '.lumen-doc h2',
      '.lumen-doc p',
      '.lumen-doc p code',
      '.lumen-doc-toc nav a',
    ];
    const typography = async () => {
      const metrics = await page.evaluate(async (targets) => {
        await document.fonts.ready;
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        return targets.map((selector) => {
          const node = document.querySelector(selector)!;
          const style = getComputedStyle(node);
          const range = document.createRange();
          range.selectNodeContents(node);
          return {
            selector,
            family: style.fontFamily,
            weight: style.fontWeight,
            size: style.fontSize,
            lineHeight: style.lineHeight,
            textWidth: range.getBoundingClientRect().width,
            height: node.getBoundingClientRect().height,
          };
        });
      }, selectors);
      // A CSS stack can be unchanged while the selected face switches underneath it.
      const { root } = await cdp.send('DOM.getDocument');
      return Promise.all(
        metrics.map(async (metric) => {
          const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: metric.selector });
          const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
          expect(fonts.length, metric.selector).toBeGreaterThan(0);
          return { ...metric, faces: fonts.map((face) => face.postScriptName).sort() };
        })
      );
    };
    let release!: () => void;
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/assets/*.js', async (route) => {
      await hold;
      await route.continue();
    });
    try {
      await page.goto(`${prefix}/docs/ops/pipeline/`, { waitUntil: 'commit' });
      const outline = page.locator('.lumen-doc-toc nav');
      const first = outline.locator('a').first();
      await expect(first).toBeVisible();
      await expect(page.locator('.header-actions button').first()).toBeDisabled();
      const before = await typography();
      release();
      await expect(first).toHaveAttribute('aria-current', 'location');
      await expect(page.locator('.header-actions button').first()).toBeEnabled();
      expect(await typography()).toEqual(before);
      const second = outline.locator('a').nth(1);
      await second.click();
      await expect(second).toHaveAttribute('aria-current', 'location');
      expect(await typography()).toEqual(before);
    } finally {
      release();
      await page.unrouteAll({ behavior: 'wait' });
      await cdp.detach();
    }
  });
}

test('the desktop manual keeps its native links, keyboard focus and reading position', async ({ page }) => {
  const chunks: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/\/assets\/en\.[^/]+\.js$/.test(request.url())) chunks.push(request.url());
  });
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/assets/*.js', async (route) => {
    await held;
    await route.continue();
  });
  const rail = page.locator('.lumen-doc-sidebar');
  const current = rail.locator('a[aria-current="page"]');
  const previous = rail.locator('a[href="/docs/ops/deploy/"]');
  const position = () => rail.evaluate((el) => el.scrollTop);
  try {
    await page.goto('/docs/ops/pipeline/', { waitUntil: 'commit' });
    await expect(rail).toHaveAttribute('data-prism-sidebar-ready', /.+/);
    await expect(current).toBeInViewport();
    await expect(current).toHaveAttribute('href', '/docs/ops/pipeline/');
    const original = await current.elementHandle();
    await previous.evaluate((el) => el.focus({ preventScroll: true }));
    const before = await position();
    expect(before).toBeGreaterThan(0);
    release();
    await expect(page.getByRole('button', { name: 'Color theme: system' })).toBeEnabled();
    await expect(rail).not.toHaveAttribute('data-prism-sidebar-ready');
    expect(await original.evaluate((el) => el.isConnected)).toBe(true);
    await expect(previous).toBeFocused();
    expect(await position()).toEqual(before);
    await previous.press('Enter');
    await expect(page).toHaveURL(/\/docs\/ops\/deploy\/$/);
    await expect(current).toHaveAttribute('href', '/docs/ops/deploy/');
    await expect(current).toBeInViewport();
    expect(await position()).toEqual(before);
    await page.goBack();
    await expect(current).toHaveAttribute('href', '/docs/ops/pipeline/');
    expect(await position()).toEqual(before);
    expect(chunks).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    release();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

for (const outcome of ['delayed', 'missing']) {
  test(`the header stays interactive with a ${outcome} manual chunk`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const chunk = /\/assets\/en\.[^/]+\.js$/;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(chunk, async (route) => {
      await gate;
      if (outcome === 'missing') await route.fulfill({ status: 404 });
      else await route.continue();
    });
    const install = page.locator('#xec-manual a[href="/docs/introduction/installation/"]');
    const browse = page.locator('[data-component="MobileManual"] button');
    const search = page.getByRole('searchbox', { name: 'Search query' });
    try {
      await page.goto('/docs/introduction/', { waitUntil: 'domcontentloaded' });
      await expect(install).toBeVisible();
      await Promise.all([page.waitForRequest(chunk), page.setViewportSize({ width: 390, height: 844 })]);
      await expect(browse).toBeDisabled();
      await page.getByRole('button', { name: 'Color theme: system' }).click();
      await page.getByRole('menuitemradio', { name: 'Dark', exact: true }).click();
      await page.getByRole('button', { name: 'Search documentation' }).click();
      await expect(search).toBeVisible();
    } finally {
      release();
    }
    if (outcome === 'missing') await expect(browse).toHaveCount(0);
    else await expect(browse).toBeEnabled();
    await expect(search).toBeFocused();
    await search.press('Escape');
    await expect(page.getByRole('button', { name: 'Color theme: dark' })).toBeVisible();
    if (outcome === 'delayed') await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(install).toBeVisible();
    await install.click();
    await expect(page).toHaveURL(/\/docs\/introduction\/installation\/$/);
    expect(errors).toEqual([]);
  });
}

test('documentation retains navigation, syntax highlighting and current-section tracking', async ({ page }) => {
  await page.goto('/docs/ops/pipeline');
  await expect(page.locator('.lumen-doc h1')).toHaveText('Pipeline Engine');
  const tokens = page.locator('.lumen-doc .shiki span');
  await expect(tokens.first()).toBeVisible();
  // Shared stylesheets and inline styles must both paint distinct token colors.
  const colors = await tokens.evaluateAll(
    (items) =>
      new Set(items.filter((item) => item.textContent?.trim()).map((item) => getComputedStyle(item).color)).size
  );
  expect(colors).toBeGreaterThan(2);
  const heading = page.locator('.lumen-doc h2').last();
  const id = await heading.getAttribute('id');
  const sectionNav = page.getByRole('navigation', { name: 'Table of contents', exact: true });
  await sectionNav.locator(`a[href="#${id}"]`).click();
  await expect(sectionNav.locator('a[aria-current="location"]')).toHaveAttribute('href', `#${encodeURIComponent(id!)}`);
  await expect(page.locator('.lumen-pagination-prev .lumen-pagination-direction')).toHaveText('Previous');
  await expect(page.locator('.lumen-pagination-next .lumen-pagination-direction')).toHaveText('Next');
  await expect(page.locator('.lumen-pagination-arrow')).toHaveCount(2);
  await page.goto('/docs/introduction');
  await expect(page.locator('.lumen-pagination-prev')).toHaveCount(0);
  const nav = await page.locator('.lumen-pagination').boundingBox();
  const next = await page.locator('.lumen-pagination-next').boundingBox();
  expect(next!.x).toBeGreaterThan(nav!.x + nav!.width * 0.45);
});

test('mobile navigation and content fit the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Navigation', exact: true })
    .getByRole('link', { name: 'Learn', exact: true })
    .click();
  await expect(page.locator('.lumen-doc h1')).toBeVisible();
  await page.getByRole('button', { name: 'Browse documentation', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'The Xec manual', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
});

test('visual evidence covers coherent light/dark themes, mobile and file-tree docs', async ({
  page,
  browser,
  baseURL,
}, info) => {
  const styles = (element: Element) => {
    const value = getComputedStyle(element);
    return {
      color: value.color,
      background: value.backgroundColor,
      borderRadius: value.borderRadius,
      display: value.display,
      fontFamily: value.fontFamily,
      fontSize: value.fontSize,
      outline: value.outline,
    };
  };
  const ssr = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
    colorScheme: 'dark',
    viewport: { width: 1440, height: 1000 },
  });
  try {
    const initial = await ssr.newPage();
    await initial.goto('/');
    const button = initial.getByRole('link', { name: 'Start building', exact: true });
    await expect(button).toBeVisible();
    await info.attach('cta-ssr-styles.json', {
      body: JSON.stringify(await button.evaluate(styles)),
      contentType: 'application/json',
    });
    await initial.screenshot({ path: info.outputPath('home-ssr.png') });
    await expect(button).toHaveCSS('background-color', 'rgb(184, 176, 255)');
  } finally {
    await ssr.close();
  }
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Color theme: system' })).toBeVisible();
  await expect(page.locator('.xec-site')).toHaveCSS('background-color', 'rgb(250, 250, 247)');
  await expect(page.locator('.brand')).toHaveCSS('color', 'rgb(32, 32, 43)');
  const primary = page.getByRole('link', { name: 'Start building', exact: true });
  await info.attach('cta-light-styles.json', {
    body: JSON.stringify(await primary.evaluate(styles)),
    contentType: 'application/json',
  });
  await page.screenshot({ path: info.outputPath('home-light.png'), fullPage: true });
  await expect(primary).toHaveCSS('background-color', 'rgb(91, 63, 211)');
  await primary.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(primary).toBeFocused();
  await info.attach('cta-keyboard-styles.json', {
    body: JSON.stringify({
      ...(await primary.evaluate(styles)),
      focusVisible: await primary.evaluate((element) => element.matches(':focus-visible')),
    }),
    contentType: 'application/json',
  });
  await page.screenshot({ path: info.outputPath('cta-keyboard.png') });
  await primary.hover();
  await info.attach('cta-light-hover-styles.json', {
    body: JSON.stringify(await primary.evaluate(styles)),
    contentType: 'application/json',
  });
  await page.getByRole('button', { name: 'Color theme: system' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark', exact: true }).click();
  await expect(page.locator('.xec-site')).toHaveCSS('background-color', 'rgb(16, 17, 22)');
  await primary.blur();
  await page.mouse.move(0, 0);
  await info.attach('cta-dark-styles.json', {
    body: JSON.stringify(await primary.evaluate(styles)),
    contentType: 'application/json',
  });
  await page.screenshot({ path: info.outputPath('home-dark.png'), fullPage: true });
  await expect(primary).toHaveCSS('background-color', 'rgb(184, 176, 255)');
  const workflow = page.locator('.workflow-card').first();
  await expect(workflow).toHaveClass(/MuiCardActionArea-root/);
  await expect(workflow).toHaveCSS('display', 'flex');
  await expect(workflow).toHaveCSS('padding-left', '23px');
  await expect(workflow).toHaveCSS('border-width', '1px');
  await expect(workflow).toHaveCSS('background-color', 'rgb(25, 27, 35)');
  await expect(page.locator('.install-command')).toHaveCSS('font-size', '13px');
  const install = page.locator('.install-command');
  await expect(install).toHaveAccessibleName('Install the Xec CLI from the public registry');
  await expect(install).toHaveAttribute('href', '/docs/introduction/installation/');
  const command = `npm i -D -E @xec-sh/cli@${cliPackage.version} --registry=https://registry.omnitron.dev/`;
  await expect(install.locator('code')).toHaveText(command);
  expect(await install.locator('code').textContent()).toBe(command);
  await expect(install.locator('code span')).toHaveCSS('display', 'inline-block');
  await page.setViewportSize({ width: 320, height: 844 });
  await expect(page.getByRole('link', { name: 'Xec home', exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('home-mobile-320.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expect(workflow).toHaveCSS('padding-left', '21px');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: info.outputPath('home-mobile.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/docs/configuration/overview#file-structure');
  await expect(page.locator('.lumen-file-tree')).toBeVisible();
  await expect(page.locator('#xec-manual-items')).toHaveCount(0);
  await expect(page.locator('#xec-manual a[href="/docs/configuration/overview/"]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('documentation-tree.png') });
  await page.goto('/docs/ops/pipeline');
  const sectionNav = page.getByRole('navigation', { name: 'Table of contents', exact: true });
  await sectionNav.locator('a[href="#matrix-builds"]').click();
  await expect(sectionNav.locator('a[aria-current="location"]')).toHaveAttribute('href', '#matrix-builds');
  await page.screenshot({ path: info.outputPath('documentation-toc.png') });
});

for (const route of [
  '/docs/introduction/ecosystem',
  '/docs/introduction/architecture',
  '/docs/core/execution-engine/overview',
  '/docs/core/execution-engine/adapters/concept',
]) {
  test(`Lumen renders every diagram on ${route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(route);
    const diagrams = page.locator('.lumen-diagram-mermaid');
    expect(await diagrams.count()).toBeGreaterThan(0);
    for (const diagram of await diagrams.all()) {
      await diagram.scrollIntoViewIfNeeded();
      await expect(diagram.locator('.lumen-diagram-content svg')).toBeVisible();
      await expect(diagram.getByRole('alert')).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
}

test('external project links open a safe new tab', async ({ page }) => {
  await page.goto('/');
  for (const link of await page.locator('a[href^="https://"]').all()) {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(link).toHaveAttribute('rel', /noreferrer/);
  }
  await expect(page.locator('.site-colophon a')).toHaveAttribute('href', 'https://omnitron.dev/');
});

test('execution API headings retain literal identifiers and stable anchors', async ({ page }) => {
  await page.goto('/docs/scripting/basics/execution-context');
  const heading = page.locator('#understanding-target-and-');
  await expect(heading).toHaveText('Understanding $target and $');
  await expect(heading.locator('code')).toHaveCount(2);
  await expect(heading.locator('.katex')).toHaveCount(0);
  await expect(
    page
      .getByRole('navigation', { name: 'Table of contents', exact: true })
      .locator('a[href="#understanding-target-and-"]')
  ).toHaveText('Understanding $target and $');
});
