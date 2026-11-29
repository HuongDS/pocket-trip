import { expect, type Locator, type Page } from '@playwright/test';

export type TabKey = 'overview' | 'itinerary' | 'places' | 'expenses' | 'settings';

export interface TabSpec {
  key: TabKey;
  name: RegExp;
}

export const STORE_KEY = 'pockettrip:v1:store';

export const TAB_SPECS: TabSpec[] = [
  { key: 'overview', name: /tổng quan/i },
  { key: 'itinerary', name: /lịch trình/i },
  { key: 'places', name: /địa điểm/i },
  { key: 'expenses', name: /chi tiêu/i },
  { key: 'settings', name: /cài đặt(\s*\/\s*sao lưu)?/i },
];

export const EXPENSE_CATEGORY_PATTERNS: RegExp[] = [
  /ăn uống/i,
  /khách sạn/i,
  /di chuyển/i,
  /vé\s*\/\s*tham quan|vé tham quan/i,
  /mua sắm/i,
  /khác/i,
];

export interface ErrorCollector {
  pageErrors: string[];
  consoleErrors: string[];
}

export function attachErrorListeners(page: Page): ErrorCollector {
  const collector: ErrorCollector = {
    pageErrors: [],
    consoleErrors: [],
  };
  page.on('pageerror', (err) => {
    collector.pageErrors.push(err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      collector.consoleErrors.push(msg.text());
    }
  });
  return collector;
}

export async function gotoHomeReady(page: Page): Promise<void> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(getShell(page)).toBeVisible();
  await expect(getHeader(page)).toBeVisible();
  await expect(getBottomNav(page)).toBeVisible();
}

export function getShell(page: Page): Locator {
  return page.getByTestId('mobile-shell');
}

export async function getMainContent(page: Page): Promise<Locator> {
  const main = getShell(page).locator('main').first();
  return (await main.count()) > 0 ? main : getShell(page);
}

export function getHeader(page: Page): Locator {
  const shell = getShell(page);
  return shell.getByRole('banner').or(shell.locator('header')).first();
}

export function getTripSwitcherTrigger(page: Page): Locator {
  const header = getHeader(page);
  return header
    .getByRole('button', { name: /chuyển chuyến đi|chọn chuyến đi|đà lạt|chuyến đi/i })
    .or(header.getByRole('button'))
    .first();
}

export function getBottomNav(page: Page): Locator {
  return page.getByRole('navigation').last();
}

export function getNavTab(page: Page, tabName: RegExp): Locator {
  const nav = getBottomNav(page);
  return nav.getByRole('tab', { name: tabName }).or(nav.getByRole('button', { name: tabName })).first();
}

export function getQuickAddFab(page: Page): Locator {
  return page
    .locator('body > *:not([role="dialog"])')
    .getByRole('button', { name: /ghi chi tiêu nhanh/i })
    .or(page.getByRole('button', { name: /ghi chi tiêu nhanh/i }))
    .first();
}

export function getActiveDialog(page: Page): Locator {
  return page.getByRole('dialog').last();
}

export async function waitForDialogSettled(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  let prev = await dialog.boundingBox();
  await expect
    .poll(
      async () => {
        const next = await dialog.boundingBox();
        const settled =
          prev !== null &&
          next !== null &&
          Math.abs(prev.x - next.x) < 0.5 &&
          Math.abs(prev.y - next.y) < 0.5 &&
          Math.abs(prev.width - next.width) < 0.5 &&
          Math.abs(prev.height - next.height) < 0.5;
        prev = next;
        return settled;
      },
      { timeout: 3000 }
    )
    .toBe(true);
}

export async function isTabActive(tab: Locator): Promise<boolean> {
  return tab.evaluate((el) => {
    return (
      el.getAttribute('aria-current') === 'page' ||
      el.getAttribute('aria-selected') === 'true' ||
      el.getAttribute('data-state') === 'active'
    );
  });
}

export async function switchToTab(page: Page, tabName: RegExp): Promise<void> {
  const tab = getNavTab(page, tabName);
  await expect(tab).toBeVisible();
  await tab.click();
  await expect.poll(() => isTabActive(tab)).toBe(true);
}

export async function openTripSwitcher(page: Page): Promise<Locator> {
  const trigger = getTripSwitcherTrigger(page);
  await expect(trigger).toBeVisible();
  await trigger.click();
  const dialog = getActiveDialog(page);
  await waitForDialogSettled(dialog);
  return dialog;
}

export async function openNewTripSheet(page: Page): Promise<Locator> {
  const headerNewBtn = getHeader(page).getByRole('button', { name: /tạo chuyến đi mới/i });
  if ((await headerNewBtn.count()) > 0 && (await headerNewBtn.first().isVisible())) {
    await headerNewBtn.first().click();
  } else {
    const switcher = await openTripSwitcher(page);
    const cta = switcher.getByRole('button', { name: /tạo chuyến đi mới/i }).first();
    await expect(cta).toBeVisible();
    await cta.click();
  }
  const dialog = getActiveDialog(page);
  await expect(
    dialog
      .getByLabel(/tên chuyến đi/i)
      .or(dialog.getByPlaceholder(/tên chuyến đi|đà lạt/i))
      .or(dialog.getByRole('heading', { name: /tạo chuyến đi|chuyến đi mới/i }))
      .first()
  ).toBeVisible();
  await waitForDialogSettled(dialog);
  return dialog;
}

export async function getSwitcherTripButtons(dialog: Locator): Promise<Locator[]> {
  const candidates = dialog.locator('button:visible, [role="option"]:visible, [role="radio"]:visible');
  const count = await candidates.count();
  const trips: Locator[] = [];
  for (let i = 0; i < count; i++) {
    const btn = candidates.nth(i);
    const text = (await btn.innerText()).trim();
    const aria = (await btn.getAttribute('aria-label')) ?? '';
    const combined = `${text} ${aria}`.trim();
    if (!combined) continue;
    if (/^(đóng|hủy|close|x)(\b|$)/i.test(combined)) continue;
    if (/tạo chuyến đi mới/i.test(combined)) continue;
    trips.push(btn);
  }
  return trips;
}

export async function switchToNonActiveTrip(page: Page): Promise<{ previousHeader: string; nextHeader: string }> {
  const previousHeader = (await getHeader(page).innerText()).trim();
  const switcher = await openTripSwitcher(page);
  const tripButtons = await getSwitcherTripButtons(switcher);
  expect(tripButtons.length).toBeGreaterThanOrEqual(2);

  let targetBtn: Locator | null = null;
  for (const btn of tripButtons) {
    const isCurrent = await btn.evaluate((el) => {
      const txt = (el.textContent ?? '').toLowerCase();
      const ariaCurrent = el.getAttribute('aria-current');
      return (
        (ariaCurrent !== null && ariaCurrent !== 'false') ||
        el.getAttribute('aria-selected') === 'true' ||
        el.getAttribute('data-state') === 'checked' ||
        /đang chọn|hiện tại/.test(txt)
      );
    });
    if (!isCurrent) {
      targetBtn = btn;
      break;
    }
  }

  if (!targetBtn) {
    targetBtn = tripButtons[1];
  }

  await targetBtn.click();
  await expect
    .poll(async () => (await getHeader(page).innerText()).trim(), { timeout: 5000 })
    .not.toBe(previousHeader);

  if ((await page.getByRole('dialog').count()) > 0) {
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }

  const nextHeader = (await getHeader(page).innerText()).trim();
  return { previousHeader, nextHeader };
}

export async function openQuickExpenseSheet(page: Page): Promise<Locator> {
  const fab = getQuickAddFab(page);
  await expect(fab).toBeVisible();
  await fab.click();
  const dialog = getActiveDialog(page);
  await waitForDialogSettled(dialog);
  return dialog;
}

export async function dismissDialog(
  page: Page,
  method: 'close' | 'escape' | 'backdrop' = 'close'
): Promise<void> {
  const beforeCount = await page.getByRole('dialog').count();
  if (beforeCount === 0) return;

  const dialog = getActiveDialog(page);
  if (method === 'escape') {
    await page.keyboard.press('Escape');
  } else if (method === 'backdrop') {
    const box = await dialog.boundingBox();
    const clickX = box ? Math.max(10, box.x + box.width / 2) : 10;
    const clickY = box && box.y > 24 ? Math.max(10, box.y / 2) : 10;
    await page.mouse.click(clickX, clickY);
  } else {
    const closeBtn = dialog
      .getByRole('button', { name: /đóng|hủy|close/i })
      .or(dialog.locator('button[aria-label*="Đóng" i], button[aria-label*="Close" i]'))
      .first();
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();
  }

  await expect
    .poll(async () => page.getByRole('dialog').count(), { timeout: 5000 })
    .toBeLessThan(beforeCount);
}

export async function assertLightModeAndContrast(
  page: Page,
  rootSelector = '[data-testid="mobile-shell"]'
): Promise<void> {
  const report = await page.evaluate((selector) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d');

    function parseCssColor(colorStr: string): [number, number, number, number] {
      if (!ctx || !colorStr || colorStr === 'transparent') return [0, 0, 0, 0];
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000000';
      ctx.fillStyle = colorStr;
      ctx.fillRect(0, 0, 1, 1);
      const data = ctx.getImageData(0, 0, 1, 1).data;
      return [data[0], data[1], data[2], data[3] / 255];
    }

    function compositeOver(
      fg: [number, number, number, number],
      bg: [number, number, number]
    ): [number, number, number] {
      const a = fg[3];
      return [
        Math.round(fg[0] * a + bg[0] * (1 - a)),
        Math.round(fg[1] * a + bg[1] * (1 - a)),
        Math.round(fg[2] * a + bg[2] * (1 - a)),
      ];
    }

    function getEffectiveBg(el: Element | null): [number, number, number] {
      const chain: Element[] = [];
      let cur: Element | null = el;
      while (cur) {
        chain.unshift(cur);
        cur = cur.parentElement;
      }
      let rgb: [number, number, number] = [255, 255, 255];
      for (const node of chain) {
        const bg = parseCssColor(getComputedStyle(node).backgroundColor);
        if (bg[3] > 0) rgb = compositeOver(bg, rgb);
      }
      return rgb;
    }

    function relativeLuminance([r, g, b]: [number, number, number]): number {
      const toLinear = (v: number): number => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    }

    function contrastRatio(l1: number, l2: number): number {
      const lighter = Math.max(l1, l2);
      const darker = Math.min(l1, l2);
      return (lighter + 0.05) / (darker + 0.05);
    }

    const html = document.documentElement;
    const htmlStyle = getComputedStyle(html);
    const matchedRoots = Array.from(document.querySelectorAll(selector));
    const root =
      (selector === '[role="dialog"]' ? matchedRoots[matchedRoots.length - 1] : matchedRoots[0]) ??
      document.querySelector('[data-testid="mobile-shell"]') ??
      document.body;

    const bodyBgLum = relativeLuminance(getEffectiveBg(document.body));
    const rootBgLum = relativeLuminance(getEffectiveBg(root));

    const issues: string[] = [];
    const candidates = Array.from(
      root.querySelectorAll('h1, h2, h3, p, button, a, label, [role="tab"]')
    ).filter((el) => {
      const rect = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return (
        rect.width > 10 &&
        rect.height > 10 &&
        st.visibility !== 'hidden' &&
        st.display !== 'none' &&
        (el.textContent ?? '').trim().length > 0
      );
    });

    let checkedCount = 0;
    for (const el of candidates) {
      const st = getComputedStyle(el);
      if (
        (el as HTMLButtonElement).disabled ||
        el.getAttribute('aria-disabled') === 'true' ||
        el.closest('[disabled], [aria-disabled="true"]') !== null
      ) {
        continue;
      }

      let effectiveOpacity = 1;
      let opNode: Element | null = el;
      while (opNode) {
        const nodeOpacity = parseFloat(getComputedStyle(opNode).opacity);
        if (Number.isFinite(nodeOpacity)) {
          effectiveOpacity *= Math.max(0, Math.min(1, nodeOpacity));
        }
        opNode = opNode.parentElement;
      }

      const bgRgb = getEffectiveBg(el);
      const fgRgba = parseCssColor(st.color);
      fgRgba[3] *= effectiveOpacity;
      const fgRgb = compositeOver(fgRgba, bgRgb);
      const bgLum = relativeLuminance(bgRgb);
      const fgLum = relativeLuminance(fgRgb);
      const ratio = contrastRatio(fgLum, bgLum);

      const fontSize = parseFloat(st.fontSize);
      const fontWeight = parseInt(st.fontWeight, 10) || 400;
      const isLargeText = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const minRatio = isLargeText ? 3.0 : 4.5;

      checkedCount++;
      const isInactiveNav =
        el.closest('nav') !== null &&
        el.getAttribute('aria-current') !== 'page' &&
        el.getAttribute('aria-selected') !== 'true' &&
        el.getAttribute('data-state') !== 'active';

      const effectiveMin = isInactiveNav ? 3.0 : minRatio;
      if (ratio < effectiveMin) {
        issues.push(
          `Low contrast (${ratio.toFixed(2)} < ${effectiveMin}) on <${el.tagName.toLowerCase()}> "${(el.textContent ?? '').trim().slice(0, 30)}"`
        );
      }
    }

    return {
      colorScheme: htmlStyle.colorScheme,
      hasDarkClass: html.classList.contains('dark'),
      bodyDarkClass: document.body.classList.contains('dark'),
      bodyBgLum,
      rootBgLum,
      checkedCount,
      issues,
    };
  }, rootSelector);

  expect(report.colorScheme).toMatch(/light/);
  expect(report.colorScheme).not.toBe('dark');
  expect(report.hasDarkClass).toBe(false);
  expect(report.bodyDarkClass).toBe(false);
  expect(report.bodyBgLum).toBeGreaterThanOrEqual(0.75);
  expect(report.rootBgLum).toBeGreaterThanOrEqual(0.75);
  expect(report.checkedCount).toBeGreaterThan(0);
  expect(report.issues).toEqual([]);
}

export async function assertDesktopShellAndFixedChrome(page: Page): Promise<void> {
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  const vw = viewport!.width;
  const vh = viewport!.height;

  const shell = getShell(page);
  await expect(shell).toBeVisible();
  const shellBox = await shell.boundingBox();
  expect(shellBox).not.toBeNull();

  expect(shellBox!.width).toBeGreaterThanOrEqual(360);
  expect(shellBox!.width).toBeLessThanOrEqual(430.5);
  expect(shellBox!.height).toBeGreaterThanOrEqual(vh - 1);

  const shellCenter = shellBox!.x + shellBox!.width / 2;
  expect(Math.abs(shellCenter - vw / 2)).toBeLessThanOrEqual(4);

  const header = getHeader(page);
  await expect(header).toBeVisible();
  const headerBox = await header.boundingBox();
  expect(headerBox).not.toBeNull();
  expect(headerBox!.x).toBeGreaterThanOrEqual(shellBox!.x - 1);
  expect(headerBox!.x + headerBox!.width).toBeLessThanOrEqual(shellBox!.x + shellBox!.width + 1);

  const nav = getBottomNav(page);
  await expect(nav).toBeVisible();
  const navBox = await nav.boundingBox();
  expect(navBox).not.toBeNull();
  expect(navBox!.width).toBeLessThanOrEqual(430.5);
  expect(navBox!.x).toBeGreaterThanOrEqual(shellBox!.x - 1);
  expect(navBox!.x + navBox!.width).toBeLessThanOrEqual(shellBox!.x + shellBox!.width + 1);
  expect(navBox!.y + navBox!.height).toBeLessThanOrEqual(vh + 1);

  const fab = getQuickAddFab(page);
  await expect(fab).toBeVisible();
  const fabBox = await fab.boundingBox();
  expect(fabBox).not.toBeNull();
  expect(fabBox!.x).toBeGreaterThanOrEqual(shellBox!.x - 1);
  expect(fabBox!.x + fabBox!.width).toBeLessThanOrEqual(shellBox!.x + shellBox!.width + 1);
  expect(fabBox!.y + fabBox!.height).toBeLessThanOrEqual(vh + 1);
}

export async function assertDialogContainedInShellOnDesktop(page: Page): Promise<void> {
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  const shellBox = await getShell(page).boundingBox();
  const dialog = getActiveDialog(page);
  await waitForDialogSettled(dialog);
  const dialogBox = await dialog.boundingBox();
  expect(shellBox).not.toBeNull();
  expect(dialogBox).not.toBeNull();
  expect(dialogBox!.width).toBeLessThanOrEqual(432);
  expect(dialogBox!.x).toBeGreaterThanOrEqual(shellBox!.x - 2);
  expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(shellBox!.x + shellBox!.width + 2);
  const dialogCenter = dialogBox!.x + dialogBox!.width / 2;
  expect(Math.abs(dialogCenter - viewport!.width / 2)).toBeLessThanOrEqual(4);
}

export async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    const shell = document.querySelector('[data-testid="mobile-shell"]');
    return {
      docScrollWidth: doc.scrollWidth,
      docClientWidth: doc.clientWidth,
      bodyScrollWidth: body.scrollWidth,
      bodyClientWidth: body.clientWidth,
      shellScrollWidth: shell ? shell.scrollWidth : 0,
      shellClientWidth: shell ? shell.clientWidth : 0,
    };
  });

  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth);
  expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(metrics.bodyClientWidth);
  if (metrics.shellClientWidth > 0) {
    expect(metrics.shellScrollWidth).toBeLessThanOrEqual(metrics.shellClientWidth + 1);
  }
}

export interface BoxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function assertMinTouchTarget(
  locator: Locator,
  label: string,
  minPx = 43.5
): Promise<BoxRect> {
  await expect(locator, `Expected ${label} to be visible`).toBeVisible();
  const box = await locator.boundingBox();
  expect(box, `Expected ${label} to have a bounding box`).not.toBeNull();
  expect(box!.width, `${label} width (${box!.width}) < ${minPx}`).toBeGreaterThanOrEqual(minPx);
  expect(box!.height, `${label} height (${box!.height}) < ${minPx}`).toBeGreaterThanOrEqual(minPx);
  return box!;
}

export async function assertShellTouchTargets(page: Page): Promise<void> {
  await assertMinTouchTarget(getTripSwitcherTrigger(page), 'TopHeader Trip Switcher');

  const tabBoxes: BoxRect[] = [];
  for (const spec of TAB_SPECS) {
    const box = await assertMinTouchTarget(getNavTab(page, spec.name), `BottomNav tab (${spec.key})`);
    tabBoxes.push(box);
  }

  const fabBox = await assertMinTouchTarget(getQuickAddFab(page), 'Quick Add (+) FAB');

  for (let i = 0; i < tabBoxes.length; i++) {
    const t = tabBoxes[i];
    const overlaps =
      fabBox.x < t.x + t.width - 1 &&
      fabBox.x + fabBox.width > t.x + 1 &&
      fabBox.y < t.y + t.height - 1 &&
      fabBox.y + fabBox.height > t.y + 1;
    expect(overlaps, `Quick Add FAB overlaps BottomNav tab #${i}`).toBe(false);
  }
}

export async function assertOpenDialogTouchTargets(page: Page): Promise<void> {
  const dialog = getActiveDialog(page);
  await waitForDialogSettled(dialog);

  const controls = dialog.locator('button:visible, [role="button"]:visible, a[href]:visible');
  const count = await controls.count();
  expect(count).toBeGreaterThan(0);

  for (let i = 0; i < count; i++) {
    const ctrl = controls.nth(i);
    const aria = await ctrl.getAttribute('aria-label');
    const text = (await ctrl.innerText()).trim();
    const label = aria || text || `dialog control #${i}`;
    await assertMinTouchTarget(ctrl, `Dialog control [${label}]`);
  }
}

export async function assertTabularNums(page: Page): Promise<void> {
  const result = await page.evaluate(() => {
    const root = document.querySelector('[data-testid="mobile-shell"]') ?? document.body;
    const currencyRe = /\d[\d.,]*\s*₫/;
    const dateTimeRe = /\b(\d{2}\/\d{2}(?:\/\d{4})?|([01]\d|2[0-3]):[0-5]\d)\b/;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const matched: Array<{ text: string; tag: string; fvn: string; ffs: string }> = [];
    const failures: Array<{ text: string; tag: string; fvn: string; ffs: string }> = [];

    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = (node.textContent ?? '').trim();
      if (!text) continue;
      if (!currencyRe.test(text) && !dateTimeRe.test(text)) continue;

      const el = node.parentElement;
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (rect.width <= 1 || rect.height <= 1 || st.visibility === 'hidden' || st.display === 'none') {
        continue;
      }

      const fvn = st.fontVariantNumeric || '';
      const ffs = st.fontFeatureSettings || '';
      const entry = { text: text.slice(0, 40), tag: el.tagName.toLowerCase(), fvn, ffs };
      matched.push(entry);

      if (!fvn.includes('tabular-nums') && !ffs.includes('tnum')) {
        failures.push(entry);
      }
    }

    return { matchedCount: matched.length, failures };
  });

  expect(result.matchedCount, 'Expected visible currency or date/time values on page').toBeGreaterThan(0);
  expect(result.failures, `Elements missing tabular-nums: ${JSON.stringify(result.failures)}`).toEqual([]);
}

export async function assertSafeAreaSupport(page: Page): Promise<void> {
  const check = await page.evaluate(() => {
    const viewportMeta =
      document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '';
    const navs = document.querySelectorAll('nav');
    const nav = navs.length > 0 ? navs[navs.length - 1] : null;
    const targets: Element[] = [];
    if (nav) {
      targets.push(nav);
      if (nav.parentElement) targets.push(nav.parentElement);
      targets.push(...Array.from(nav.children));
    }

    const styleRules: CSSStyleRule[] = [];
    function scanRuleList(rules: CSSRuleList): void {
      for (const rule of Array.from(rules)) {
        // Check CSSStyleRule FIRST because Chrome 158+ (CSS Nesting) exposes a truthy .cssRules (length === 0) on CSSStyleRule
        if (rule instanceof CSSStyleRule) {
          styleRules.push(rule);
          if ('cssRules' in rule && rule.cssRules && rule.cssRules.length > 0) {
            scanRuleList(rule.cssRules);
          }
        } else if (
          'cssRules' in rule &&
          (rule as CSSGroupingRule).cssRules &&
          (rule as CSSGroupingRule).cssRules.length > 0
        ) {
          scanRuleList((rule as CSSGroupingRule).cssRules);
        }
      }
    }

    for (const sheet of Array.from(document.styleSheets)) {
      try {
        if (sheet.cssRules && sheet.cssRules.length > 0) {
          scanRuleList(sheet.cssRules);
        }
      } catch {
        // Ignore cross-origin sheets if any
      }
    }

    const safeVarNames = new Set<string>();
    for (const rule of styleRules) {
      for (let i = 0; i < rule.style.length; i++) {
        const prop = rule.style.item(i);
        if (prop.startsWith('--') && rule.style.getPropertyValue(prop).includes('safe-area-inset-bottom')) {
          safeVarNames.add(prop);
        }
      }
    }

    const usesSafeAreaExpr = (raw: string): boolean => {
      if (raw.includes('safe-area-inset-bottom')) return true;
      for (const varName of safeVarNames) {
        if (raw.includes(`var(${varName})`)) return true;
      }
      return false;
    };

    const inlineSafeArea = targets.some((el) => {
      const style = (el as HTMLElement).style;
      return (
        usesSafeAreaExpr(style?.paddingBottom ?? '') ||
        usesSafeAreaExpr(style?.marginBottom ?? '')
      );
    });

    let matchedRuleCount = 0;
    let globalRuleCount = 0;

    for (const rule of styleRules) {
      if (usesSafeAreaExpr(rule.cssText)) {
        globalRuleCount++;
        try {
          if (targets.some((el) => el.matches(rule.selectorText))) {
            matchedRuleCount++;
          }
        } catch {
          // Ignore pseudo/complex selectors
        }
      }
    }

    return { viewportMeta, inlineSafeArea, matchedRuleCount, globalRuleCount };
  });

  expect(check.viewportMeta).toContain('viewport-fit=cover');
  expect(
    check.inlineSafeArea || check.matchedRuleCount > 0,
    `Bottom nav (or wrapper/child) must bind safe-area-inset-bottom (global rules=${check.globalRuleCount}, matched=${check.matchedRuleCount})`
  ).toBe(true);
}

export async function assertBottomBarScrollClearance(page: Page): Promise<void> {
  await page.evaluate(async () => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    const main = document.querySelector('main');
    if (main && main.scrollHeight > main.clientHeight) {
      main.scrollTop = main.scrollHeight;
    }
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
  });

  const navBox = await getBottomNav(page).boundingBox();
  const fabBox = await getQuickAddFab(page).boundingBox();
  expect(navBox).not.toBeNull();
  expect(fabBox).not.toBeNull();

  const occlusion = await page.evaluate(
    ({ navTop, fab }) => {
      const main =
        document.querySelector('main') ??
        document.querySelector('[data-testid="mobile-shell"]') ??
        document.body;
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      let lastContentRect: DOMRect | null = null;
      let lastContentText = '';

      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (!(node.textContent ?? '').trim()) continue;
        const el = node.parentElement;
        if (!el) continue;
        const st = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1 || st.visibility === 'hidden' || st.display === 'none') {
          continue;
        }
        if (!lastContentRect || r.bottom > lastContentRect.bottom) {
          lastContentRect = r;
          lastContentText = (node.textContent ?? '').trim().slice(0, 40);
        }
      }

      if (!lastContentRect) {
        return {
          hasContent: false,
          coveredByNav: false,
          coveredByFab: false,
          lastBottom: 0,
          lastContentText: '',
        };
      }

      const coveredByNav = lastContentRect.bottom > navTop + 1;

      let fabHitsLastText = false;
      const interLeft = Math.max(lastContentRect.left, fab.x);
      const interRight = Math.min(lastContentRect.right, fab.x + fab.width);
      const interTop = Math.max(lastContentRect.top, fab.y);
      const interBottom = Math.min(lastContentRect.bottom, fab.y + fab.height);

      if (interRight - interLeft > 1 && interBottom - interTop > 1) {
        const sampleFracs = [0.25, 0.5, 0.75];
        for (const fx of sampleFracs) {
          for (const fy of sampleFracs) {
            const px = Math.min(
              Math.max(interLeft + (interRight - interLeft) * fx, 1),
              window.innerWidth - 1
            );
            const py = Math.min(
              Math.max(interTop + (interBottom - interTop) * fy, 1),
              window.innerHeight - 1
            );
            const hit = document.elementFromPoint(px, py);
            if (hit !== null && Boolean(hit.closest('button[aria-label*="Ghi chi tiêu nhanh" i]'))) {
              fabHitsLastText = true;
              break;
            }
          }
          if (fabHitsLastText) break;
        }
      }

      return {
        hasContent: true,
        coveredByNav,
        coveredByFab: fabHitsLastText,
        lastBottom: lastContentRect.bottom,
        lastContentText,
      };
    },
    { navTop: navBox!.y, fab: fabBox! }
  );

  expect(occlusion.hasContent).toBe(true);
  expect(
    occlusion.coveredByNav,
    `Last content "${occlusion.lastContentText}" (bottom=${occlusion.lastBottom}) occluded by BottomNav (top=${navBox!.y})`
  ).toBe(false);
  expect(
    occlusion.coveredByFab,
    `Last content "${occlusion.lastContentText}" occluded by Quick Add FAB`
  ).toBe(false);
}

export async function assertNoNetworkBadgeInHeader(page: Page): Promise<void> {
  const headerText = await getHeader(page).innerText();
  expect(headerText).not.toMatch(
    /\b(online|offline|ngoại tuyến|trực tuyến|mất mạng|đang kết nối)\b/i
  );
}

export async function assertNoFxOrDailyAllowance(page: Page): Promise<void> {
  const bodyText = await page.locator('body').innerText();
  expect(bodyText).not.toMatch(/tỷ giá|quy đổi|exchange\s*rate|ngoại tệ|chuyển đổi tiền tệ/i);
  expect(bodyText).not.toMatch(/\b(USD|JPY|EUR|THB|KRW|SGD)\b/);
  expect(bodyText).not.toMatch(/hạn mức\s*(gợi ý|trung bình)?\s*\/?\s*ngày|daily\s*allowance/i);
}

export function parseVndAmount(rawText: string): number {
  const normalized = rawText.replace(/\u2212/g, '-').trim();
  const match = normalized.match(/(-?\s*\d[\d.]*)\s*₫/);
  if (!match) {
    throw new Error(`Could not parse VND amount from: "${rawText}"`);
  }
  const compact = match[1].replace(/\s+/g, '').replace(/\./g, '');
  const value = Number.parseInt(compact, 10);
  if (Number.isNaN(value)) {
    throw new Error(`Parsed NaN from VND string: "${rawText}"`);
  }
  return value;
}

export async function seedCorruptStore(page: Page): Promise<void> {
  await page.addInitScript((key: string) => {
    window.localStorage.setItem(key, '{corrupt-json!!!');
  }, STORE_KEY);
}

export interface TripRecord extends Record<string, unknown> {
  id: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: string;
  localCurrency?: string;
  exchangeRate?: number;
  totalBudget: number;
  createdAt?: string;
}

export interface ExpenseRecord extends Record<string, unknown> {
  id: string;
  tripId: string;
  amount: number;
  currency: string;
  amountInBase: number;
  category: 'food' | 'hotel' | 'transport' | 'ticket' | 'shopping' | 'other';
  date: string;
  note?: string;
  createdAt?: string;
}

export interface ItineraryRecord extends Record<string, unknown> {
  id: string;
  tripId: string;
  dayNumber: number;
  date: string;
  startTime: string;
  title: string;
  isDone: boolean;
  order: number;
}

export interface PlaceRecord extends Record<string, unknown> {
  id: string;
  tripId: string;
  name: string;
  category: 'hotel' | 'food' | 'cafe' | 'spot';
  status: 'planned' | 'booked' | 'visited';
}

export interface StoreMutationContext {
  trips: TripRecord[];
  activeTripId: string;
  setActiveTripId: (tripId: string) => void;
  expenses: ExpenseRecord[];
  setExpenses: (next: ExpenseRecord[]) => void;
  itinerary: ItineraryRecord[];
  setItinerary: (next: ItineraryRecord[]) => void;
  places: PlaceRecord[];
  setPlaces: (next: PlaceRecord[]) => void;
}

export async function mutateSeededStoreAndReload(
  page: Page,
  mutator: (ctx: StoreMutationContext) => void
): Promise<void> {
  const hasStore = await page.evaluate((key: string) => {
    return window.localStorage.getItem(key) !== null;
  }, STORE_KEY);

  if (!hasStore) {
    await gotoHomeReady(page);
    await page.waitForFunction(
      (key: string) => window.localStorage.getItem(key) !== null,
      STORE_KEY
    );
  }

  const rawJson = await page.evaluate((key: string) => {
    return window.localStorage.getItem(key);
  }, STORE_KEY);

  if (!rawJson) {
    throw new Error(`Expected localStorage['${STORE_KEY}'] to be initialized`);
  }

  const root = JSON.parse(rawJson) as Record<string, unknown>;

  function isRecord(val: unknown): val is Record<string, unknown> {
    return typeof val === 'object' && val !== null && !Array.isArray(val);
  }

  function isTripArray(val: unknown): val is TripRecord[] {
    return (
      Array.isArray(val) &&
      val.length > 0 &&
      val.every(
        (item) =>
          isRecord(item) &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          typeof item.totalBudget === 'number'
      )
    );
  }

  function findTripContainer(node: Record<string, unknown>): {
    container: Record<string, unknown>;
    tripsKey: string;
  } | null {
    for (const [k, v] of Object.entries(node)) {
      if (isTripArray(v)) {
        return { container: node, tripsKey: k };
      }
      if (isRecord(v)) {
        const nested = findTripContainer(v);
        if (nested) return nested;
      }
    }
    return null;
  }

  const located = findTripContainer(root);
  if (!located) {
    throw new Error('Could not dynamically locate trips array inside persisted store');
  }

  const { container, tripsKey } = located;
  const trips = container[tripsKey] as TripRecord[];
  const tripIds = new Set(trips.map((t) => t.id));

  let activeTripIdKey = '';
  for (const [k, v] of Object.entries(container)) {
    if (typeof v === 'string' && tripIds.has(v)) {
      activeTripIdKey = k;
      break;
    }
  }
  if (!activeTripIdKey) {
    for (const [k, v] of Object.entries(root)) {
      if (typeof v === 'string' && tripIds.has(v)) {
        activeTripIdKey = k;
        break;
      }
    }
  }

  function locateArrayKey(
    predicate: (item: Record<string, unknown>) => boolean,
    nameHint: RegExp
  ): string | null {
    for (const [k, v] of Object.entries(container)) {
      if (k === tripsKey) continue;
      if (Array.isArray(v) && v.length > 0 && v.every(isRecord) && predicate(v[0])) {
        return k;
      }
    }
    for (const [k, v] of Object.entries(container)) {
      if (k === tripsKey) continue;
      if (Array.isArray(v) && nameHint.test(k)) {
        return k;
      }
    }
    return null;
  }

  const expensesKey = locateArrayKey(
    (item) => typeof item.amount === 'number' && typeof item.category === 'string',
    /expense/i
  );
  const itineraryKey = locateArrayKey(
    (item) => typeof item.dayNumber === 'number' && typeof item.startTime === 'string',
    /itinerary/i
  );
  const placesKey = locateArrayKey(
    (item) => typeof item.name === 'string' && typeof item.status === 'string',
    /place/i
  );

  const ctx: StoreMutationContext = {
    trips,
    activeTripId: activeTripIdKey
      ? String((container[activeTripIdKey] ?? root[activeTripIdKey]) || trips[0].id)
      : trips[0].id,
    setActiveTripId: (tripId: string) => {
      if (activeTripIdKey && activeTripIdKey in container) {
        container[activeTripIdKey] = tripId;
      } else if (activeTripIdKey && activeTripIdKey in root) {
        root[activeTripIdKey] = tripId;
      } else {
        throw new Error(`Could not locate activeTripId key in localStorage['${STORE_KEY}']`);
      }
    },
    expenses: expensesKey ? (container[expensesKey] as ExpenseRecord[]) : [],
    setExpenses: (next: ExpenseRecord[]) => {
      if (!expensesKey) {
        throw new Error(`Could not locate expenses array key in localStorage['${STORE_KEY}']`);
      }
      container[expensesKey] = next;
    },
    itinerary: itineraryKey ? (container[itineraryKey] as ItineraryRecord[]) : [],
    setItinerary: (next: ItineraryRecord[]) => {
      if (!itineraryKey) {
        throw new Error(`Could not locate itinerary array key in localStorage['${STORE_KEY}']`);
      }
      container[itineraryKey] = next;
    },
    places: placesKey ? (container[placesKey] as PlaceRecord[]) : [],
    setPlaces: (next: PlaceRecord[]) => {
      if (!placesKey) {
        throw new Error(`Could not locate places array key in localStorage['${STORE_KEY}']`);
      }
      container[placesKey] = next;
    },
  };

  mutator(ctx);

  await page.evaluate(
    ({ key, payload }: { key: string; payload: string }) => {
      window.localStorage.setItem(key, payload);
    },
    { key: STORE_KEY, payload: JSON.stringify(root) }
  );

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(getShell(page)).toBeVisible();
  await expect(getHeader(page)).toBeVisible();
}
