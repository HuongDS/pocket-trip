import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  EXPENSE_CATEGORY_PATTERNS,
  STORE_KEY,
  TAB_SPECS,
  assertBottomBarScrollClearance,
  assertDesktopShellAndFixedChrome,
  assertDialogContainedInShellOnDesktop,
  assertLightModeAndContrast,
  assertMinTouchTarget,
  assertNoFxOrDailyAllowance,
  assertNoHorizontalOverflow,
  assertNoNetworkBadgeInHeader,
  assertOpenDialogTouchTargets,
  assertSafeAreaSupport,
  assertShellTouchTargets,
  assertTabularNums,
  attachErrorListeners,
  dismissDialog,
  getActiveDialog,
  getBottomNav,
  getHeader,
  getMainContent,
  getNavTab,
  getQuickAddFab,
  getShell,
  getSwitcherTripButtons,
  getTripSwitcherTrigger,
  gotoHomeReady,
  isTabActive,
  mutateSeededStoreAndReload,
  openNewTripSheet,
  openQuickExpenseSheet,
  openTripSwitcher,
  parseVndAmount,
  seedCorruptStore,
  switchToNonActiveTrip,
  switchToTab,
} from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

async function readOverviewBudgetValues(page: Page): Promise<{
  spent: number;
  remaining: number;
  budget: number;
}> {
  const mainText = await (await getMainContent(page)).innerText();
  const lines = mainText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const parseSlashPair = (line: string): { first: number; second: number } | null => {
    if (!/-?\s*\d[\d.]*\s*₫\s*\/\s*-?\s*\d[\d.]*\s*₫/.test(line)) return null;
    const parts = line.match(/-?\s*\d[\d.]*\s*₫/g);
    if (!parts || parts.length < 2) return null;
    return { first: parseVndAmount(parts[0]), second: parseVndAmount(parts[1]) };
  };

  const findVndNear = (
    labelRe: RegExp,
    options?: { skipLineRe?: RegExp; stopLookaheadRe?: RegExp; takeSecondOnSlash?: boolean }
  ): number | null => {
    for (let i = 0; i < lines.length; i++) {
      if (!labelRe.test(lines[i])) continue;
      if (options?.skipLineRe && options.skipLineRe.test(lines[i])) continue;

      const sameLineSlash = parseSlashPair(lines[i]);
      if (sameLineSlash) {
        return options?.takeSecondOnSlash ? sameLineSlash.second : sameLineSlash.first;
      }
      if (/₫/.test(lines[i])) {
        return parseVndAmount(lines[i]);
      }

      for (let j = i + 1; j <= Math.min(i + 2, lines.length - 1); j++) {
        if (options?.stopLookaheadRe && options.stopLookaheadRe.test(lines[j])) {
          break;
        }
        const nextSlash = parseSlashPair(lines[j]);
        if (nextSlash) {
          return options?.takeSecondOnSlash ? nextSlash.second : nextSlash.first;
        }
        if (/₫/.test(lines[j])) {
          return parseVndAmount(lines[j]);
        }
      }
    }
    return null;
  };

  const remaining = findVndNear(/số dư còn lại|còn lại/i, {
    skipLineRe: /tổng quan|tổng đã chi|tổng ngân sách/i,
    stopLookaheadRe: /tổng đã chi|đã chi|tổng ngân sách/i,
  });

  let spent = findVndNear(/tổng đã chi/i, {
    skipLineRe: /số dư còn lại|còn lại|tổng ngân sách/i,
    stopLookaheadRe: /số dư còn lại|còn lại|tổng ngân sách/i,
  });
  if (spent === null) {
    spent = findVndNear(/đã chi/i, {
      skipLineRe: /số dư còn lại|còn lại/i,
      stopLookaheadRe: /số dư còn lại|còn lại/i,
    });
  }

  let budget = findVndNear(/tổng ngân sách/i, {
    skipLineRe: /tổng quan|số dư còn lại|còn lại|ngân sách chuyến đi/i,
    stopLookaheadRe: /số dư còn lại|còn lại|tổng đã chi|đã chi/i,
    takeSecondOnSlash: true,
  });
  if (budget === null) {
    budget = findVndNear(/ngân sách/i, {
      skipLineRe: /tổng quan|ngân sách chuyến đi|số dư còn lại|còn lại|đã chi/i,
      stopLookaheadRe: /số dư còn lại|còn lại|tổng đã chi|đã chi/i,
      takeSecondOnSlash: true,
    });
  }

  const slashLine = lines.find((l) => parseSlashPair(l) !== null);
  if (slashLine) {
    const slashPair = parseSlashPair(slashLine)!;
    if (spent === null) spent = slashPair.first;
    if (budget === null) budget = slashPair.second;
  }

  if (spent === null || remaining === null || budget === null) {
    throw new Error(
      `Missing VND budget metrics in Overview (spent=${spent}, remaining=${remaining}, budget=${budget})`
    );
  }

  return { spent, remaining, budget };
}

function getNewTripFields(dialog: Locator): {
  title: Locator;
  destination: Locator;
  startDate: Locator;
  endDate: Locator;
  budget: Locator;
} {
  return {
    title: dialog
      .getByLabel(/tên chuyến đi/i)
      .or(dialog.getByPlaceholder(/tên chuyến đi|đà lạt/i))
      .first(),
    destination: dialog
      .getByLabel(/điểm đến/i)
      .or(dialog.getByPlaceholder(/điểm đến|địa điểm/i))
      .first(),
    startDate: dialog
      .getByLabel(/ngày đi|ngày bắt đầu|bắt đầu/i)
      .or(dialog.locator('input[type="date"]').first())
      .first(),
    endDate: dialog
      .getByLabel(/ngày về|ngày kết thúc|kết thúc/i)
      .or(dialog.locator('input[type="date"]').nth(1))
      .first(),
    budget: dialog
      .getByLabel(/ngân sách/i)
      .or(dialog.getByPlaceholder(/ngân sách|5\.?000\.?000/i))
      .first(),
  };
}

// ============================================================================
// TIER 1 — FEATURE COVERAGE MATRIX (40 TESTS = 5 x 8 FEATURE AREAS)
// ============================================================================

test.describe('Tier 1 — Feature Coverage', () => {
  test.describe('F1: Fixed Light Mode & High Contrast', () => {
    test('T1-F1-01: Root color-scheme and html light surface tokens', async ({ page }) => {
      await gotoHomeReady(page);
      await assertLightModeAndContrast(page, '[data-testid="mobile-shell"]');
    });

    test('T1-F1-02: High-contrast primary and muted text readability', async ({ page }) => {
      await gotoHomeReady(page);
      await assertLightModeAndContrast(page, '[data-testid="mobile-shell"]');
      await expect(getHeader(page)).toBeVisible();
      await expect(getBottomNav(page)).toBeVisible();
    });

    test('T1-F1-03: High-contrast interactive surfaces across sheets', async ({ page }) => {
      await gotoHomeReady(page);

      await openTripSwitcher(page);
      await assertLightModeAndContrast(page, '[role="dialog"]');
      await dismissDialog(page, 'escape');

      await openNewTripSheet(page);
      await assertLightModeAndContrast(page, '[role="dialog"]');
      await dismissDialog(page, 'escape');

      await openQuickExpenseSheet(page);
      await assertLightModeAndContrast(page, '[role="dialog"]');
      await dismissDialog(page, 'escape');
    });

    test('T1-F1-04: Absence of dark mode toggle anywhere in app', async ({ page }) => {
      await gotoHomeReady(page);
      const homeText = await page.locator('body').innerText();
      expect(homeText).not.toMatch(/dark\s*mode|chế độ tối|giao diện tối|theme\s*toggle/i);

      await switchToTab(page, TAB_SPECS[4].name);
      const settingsText = await page.locator('body').innerText();
      expect(settingsText).not.toMatch(/dark\s*mode|chế độ tối|giao diện tối|theme\s*toggle/i);
      expect(await page.locator('[aria-label*="dark" i], [aria-label*="tối" i]').count()).toBe(0);
    });

    test('T1-F1-05: Visual stability of Light Mode across all 5 tabs', async ({ page }) => {
      await gotoHomeReady(page);
      for (const tab of TAB_SPECS) {
        await switchToTab(page, tab.name);
        await assertLightModeAndContrast(page, '[data-testid="mobile-shell"]');
      }
    });
  });

  test.describe('F2: Mobile-First Viewport Frame & Ergonomics', () => {
    test('T1-F2-01: Mobile-first shell width and height on canonical mobile', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await gotoHomeReady(page);

      const box = await getShell(page).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThan(0);
      expect(box!.width).toBeLessThanOrEqual(390.5);
      expect(box!.height).toBeGreaterThanOrEqual(843);
      await assertNoHorizontalOverflow(page);
    });

    test('T1-F2-02: Centered 430px phone frame on desktop viewport', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await gotoHomeReady(page);

      const box = await getShell(page).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(390);
      expect(box!.width).toBeLessThanOrEqual(430.5);
      expect(box!.height).toBeGreaterThanOrEqual(799);
      const centerX = box!.x + box!.width / 2;
      expect(Math.abs(centerX - 640)).toBeLessThanOrEqual(2.5);
    });

    test('T1-F2-03: Desktop backdrop framing outside 430px shell', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await gotoHomeReady(page);

      const shellBox = await getShell(page).boundingBox();
      expect(shellBox).not.toBeNull();
      const leftMargin = shellBox!.x;
      const rightMargin = 1280 - (shellBox!.x + shellBox!.width);
      expect(leftMargin).toBeGreaterThan(400);
      expect(Math.abs(leftMargin - rightMargin)).toBeLessThanOrEqual(2.5);
      await assertNoHorizontalOverflow(page);
    });

    test('T1-F2-04: Safe-area bottom padding CSS support on Bottom Nav', async ({ page }) => {
      await gotoHomeReady(page);
      await assertSafeAreaSupport(page);
    });

    test('T1-F2-05: Primary interactive touch targets meet >= 44x44px', async ({ page }) => {
      await gotoHomeReady(page);
      await assertShellTouchTargets(page);
    });
  });

  test.describe('F3: Top Header & Seed Data Dalat Trips (NO Network Badge)', () => {
    test('T1-F3-01: Default Seed Data active trip is Da Lat in Top Header', async ({ page }) => {
      await gotoHomeReady(page);
      await expect(getHeader(page)).toContainText(/đà lạt/i);
    });

    test('T1-F3-02: Top Header renders destination and date range', async ({ page }) => {
      await gotoHomeReady(page);
      const headerText = await getHeader(page).innerText();
      expect(headerText).toMatch(/đà lạt/i);
      expect(headerText).toMatch(/\d{2}\/\d{2}(\/\d{4})?\s*[–\-→]\s*\d{2}\/\d{2}(\/\d{4})?/);
    });

    test('T1-F3-03: Top Header exposes clickable Trip Switcher trigger', async ({ page }) => {
      await gotoHomeReady(page);
      const trigger = getTripSwitcherTrigger(page);
      await assertMinTouchTarget(trigger, 'TopHeader Trip Switcher trigger');
      await expect(trigger).toBeEnabled();
      await openTripSwitcher(page);
      await dismissDialog(page, 'escape');
    });

    test('T1-F3-04: Top Header omits network status badge (Override check)', async ({ page }) => {
      await gotoHomeReady(page);
      await assertNoNetworkBadgeInHeader(page);
    });

    test('T1-F3-05: Seed Data includes at least 2 switchable trips', async ({ page }) => {
      await gotoHomeReady(page);
      const switcher = await openTripSwitcher(page);
      const trips = await getSwitcherTripButtons(switcher);
      expect(trips.length).toBeGreaterThanOrEqual(2);
      const combinedText = (await switcher.innerText()).toLowerCase();
      expect(combinedText).toMatch(/đà lạt/);
      await dismissDialog(page, 'escape');
    });
  });

  test.describe('F4: Trip Switcher & Local-First Persistence', () => {
    test('T1-F4-01: Active trip is clearly indicated inside Trip Switcher', async ({ page }) => {
      await gotoHomeReady(page);
      const switcher = await openTripSwitcher(page);
      const trips = await getSwitcherTripButtons(switcher);
      expect(trips.length).toBeGreaterThanOrEqual(2);

      let semanticActiveCount = 0;
      let svgCount = 0;
      for (const btn of trips) {
        const markers = await btn.evaluate((el) => {
          const ariaCurrent = el.getAttribute('aria-current');
          const dataState = el.getAttribute('data-state');
          const txt = (el.textContent ?? '').toLowerCase();
          const hasCheckSvg =
            el.querySelector('svg.lucide-check, svg[data-icon="check"], svg[class*="check" i]') !==
            null;
          const semantic =
            (ariaCurrent !== null && ariaCurrent !== 'false') ||
            el.getAttribute('aria-selected') === 'true' ||
            dataState === 'checked' ||
            dataState === 'active' ||
            /đang chọn|hiện tại/.test(txt) ||
            hasCheckSvg;
          return {
            semantic,
            hasSvg: el.querySelector('svg') !== null,
          };
        });
        if (markers.semantic) semanticActiveCount++;
        if (markers.hasSvg) svgCount++;
      }

      const activeCount = semanticActiveCount > 0 ? semanticActiveCount : svgCount === 1 ? 1 : 0;
      expect(activeCount).toBe(1);
      await dismissDialog(page, 'escape');
    });

    test('T1-F4-02: Switching to second Seed Data trip updates Header immediately', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      const { previousHeader, nextHeader } = await switchToNonActiveTrip(page);
      expect(nextHeader).not.toBe(previousHeader);
      expect(nextHeader.length).toBeGreaterThan(0);
    });

    test('T1-F4-03: Switching trip updates Overview budget and counts immediately', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      const dalatOverview = await (await getMainContent(page)).innerText();
      await switchToNonActiveTrip(page);
      const secondOverview = await (await getMainContent(page)).innerText();
      expect(secondOverview).not.toBe(dalatOverview);
    });

    test('T1-F4-04: Switching back to Da Lat restores Da Lat trip data', async ({ page }) => {
      await gotoHomeReady(page);
      const initialHeader = (await getHeader(page).innerText()).trim();
      const initialTitleLine =
        initialHeader
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find((l) => l.length > 0) ?? '';
      const initialOverview = (await (await getMainContent(page)).innerText()).trim();

      await switchToNonActiveTrip(page);
      const switcher = await openTripSwitcher(page);
      const tripButtons = await getSwitcherTripButtons(switcher);

      let initialTripBtn: Locator | null = null;
      for (const btn of tripButtons) {
        const text = (await btn.innerText()).trim();
        if (initialTitleLine && text.includes(initialTitleLine)) {
          initialTripBtn = btn;
          break;
        }
      }
      if (!initialTripBtn && tripButtons.length === 2) {
        for (const btn of tripButtons) {
          const isCurrent = await btn.evaluate((el) => {
            const ariaCurrent = el.getAttribute('aria-current');
            const dataState = el.getAttribute('data-state');
            return (
              (ariaCurrent !== null && ariaCurrent !== 'false') ||
              el.getAttribute('aria-selected') === 'true' ||
              dataState === 'checked' ||
              dataState === 'active' ||
              /đang chọn|hiện tại/i.test(el.textContent ?? '')
            );
          });
          if (!isCurrent) {
            initialTripBtn = btn;
            break;
          }
        }
      }
      expect(initialTripBtn).not.toBeNull();
      await initialTripBtn!.click();

      await expect
        .poll(async () => (await getHeader(page).innerText()).trim())
        .toBe(initialHeader);
      await expect
        .poll(async () => (await (await getMainContent(page)).innerText()).trim())
        .toBe(initialOverview);
    });

    test('T1-F4-05: Trip Switcher exposes "+ Tạo chuyến đi mới" CTA', async ({ page }) => {
      await gotoHomeReady(page);
      const switcher = await openTripSwitcher(page);
      const cta = switcher.getByRole('button', { name: /tạo chuyến đi mới/i }).first();
      await assertMinTouchTarget(cta, 'TripSwitcher Create Trip CTA');
      await expect(cta).toBeEnabled();
      await cta.click();
      const newTripDialog = getActiveDialog(page);
      await expect(newTripDialog).toBeVisible();
      await dismissDialog(page, 'escape');
    });
  });

  test.describe('F5: 5-Tab Bottom Navigation & Shell Views', () => {
    test('T1-F5-01: All 5 Bottom Nav tabs render with exact Vietnamese labels', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      const nav = getBottomNav(page);
      await expect(nav).toBeVisible();
      for (const spec of TAB_SPECS) {
        const tab = getNavTab(page, spec.name);
        await expect(tab).toBeVisible();
      }
    });

    test('T1-F5-02: Default landing tab is Tong quan', async ({ page }) => {
      await gotoHomeReady(page);
      const overviewTab = getNavTab(page, TAB_SPECS[0].name);
      expect(await isTabActive(overviewTab)).toBe(true);
      const shellText = await getShell(page).innerText();
      expect(shellText).toMatch(/tổng đã chi|đã chi/i);
      expect(shellText).toMatch(/số dư còn lại|còn lại/i);
    });

    test('T1-F5-03: Switching to Lich trinh and Dia diem displays seeded previews', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      const initialUrl = page.url();

      await switchToTab(page, TAB_SPECS[1].name);
      expect(page.url()).toBe(initialUrl);
      const itineraryText = await (await getMainContent(page)).innerText();
      expect(itineraryText).toMatch(/lịch trình|ngày\s*1|\d{2}:\d{2}/i);

      await switchToTab(page, TAB_SPECS[2].name);
      expect(page.url()).toBe(initialUrl);
      const placesText = await (await getMainContent(page)).innerText();
      expect(placesText).toMatch(/địa điểm|khách sạn|quán ăn|cà phê|tham quan/i);
    });

    test('T1-F5-04: Switching to Chi tieu displays seeded expenses summary', async ({ page }) => {
      await gotoHomeReady(page);
      await switchToTab(page, TAB_SPECS[3].name);
      const expensesText = await (await getMainContent(page)).innerText();
      expect(expensesText).toMatch(/chi tiêu|₫/i);
    });

    test('T1-F5-05: Switching to Cai dat/Sao luu displays settings/backup scaffold', async ({
      page,
    }) => {
      const errors = attachErrorListeners(page);
      await gotoHomeReady(page);
      await switchToTab(page, TAB_SPECS[4].name);
      const settingsText = await (await getMainContent(page)).innerText();
      expect(settingsText).toMatch(/cài đặt|sao lưu|khôi phục|dữ liệu/i);
      expect(errors.pageErrors).toEqual([]);
    });
  });

  test.describe('F6: New Trip Bottom Sheet (Phase 4-Ready Scaffold)', () => {
    test('T1-F6-01: Open New Trip Bottom Sheet from Header/Trip Switcher', async ({ page }) => {
      await gotoHomeReady(page);
      const dialog = await openNewTripSheet(page);
      await expect(dialog).toContainText(/tạo chuyến đi|chuyến đi mới/i);
      await dismissDialog(page, 'close');
    });

    test('T1-F6-02: New Trip Sheet exposes Phase 4-ready text and date fields', async ({ page }) => {
      await gotoHomeReady(page);
      const dialog = await openNewTripSheet(page);
      const fields = getNewTripFields(dialog);
      await expect(fields.title).toBeVisible();
      await expect(fields.destination).toBeVisible();
      await expect(fields.startDate).toBeVisible();
      await expect(fields.endDate).toBeVisible();
      await dismissDialog(page, 'escape');
    });

    test('T1-F6-03: New Trip Sheet exposes budget and default VND currency', async ({ page }) => {
      await gotoHomeReady(page);
      const dialog = await openNewTripSheet(page);
      const fields = getNewTripFields(dialog);
      await expect(fields.budget).toBeVisible();
      await expect(dialog).toContainText(/VND|₫/i);
      const dialogText = await dialog.innerText();
      expect(dialogText).not.toMatch(/tỷ giá|exchange\s*rate/i);
      await dismissDialog(page, 'escape');
    });

    test('T1-F6-04: Typing in New Trip Sheet scaffold fields updates input values', async ({
      page,
    }) => {
      const errors = attachErrorListeners(page);
      await gotoHomeReady(page);
      const dialog = await openNewTripSheet(page);
      const fields = getNewTripFields(dialog);

      await fields.title.fill('Phú Quốc Nghỉ Dưỡng');
      await fields.destination.fill('Phú Quốc');
      await fields.budget.fill('7500000');

      await expect(fields.title).toHaveValue('Phú Quốc Nghỉ Dưỡng');
      await expect(fields.destination).toHaveValue('Phú Quốc');
      await expect(fields.budget).toHaveValue(/7\.?500\.?000|7500000/);
      expect(errors.pageErrors).toEqual([]);
      await dismissDialog(page, 'escape');
    });

    test('T1-F6-05: New Trip Sheet dismisses cleanly via Close button', async ({ page }) => {
      await gotoHomeReady(page);
      const initialHeader = (await getHeader(page).innerText()).trim();
      const dialog = await openNewTripSheet(page);

      const closeBtn = dialog
        .getByRole('button', { name: /đóng|hủy|close/i })
        .or(dialog.locator('button[aria-label*="Đóng" i], button[aria-label*="Close" i]'))
        .first();
      await assertMinTouchTarget(closeBtn, 'NewTripSheet Close button');
      await closeBtn.click();

      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect((await getHeader(page).innerText()).trim()).toBe(initialHeader);
      await switchToTab(page, TAB_SPECS[1].name);
    });
  });

  test.describe('F7: Quick Add (+) FAB & Quick Expense Sheet (Scaffold)', () => {
    test('T1-F7-01: Quick Add (+) FAB visible across all 5 tabs', async ({ page }) => {
      await gotoHomeReady(page);
      for (const spec of TAB_SPECS) {
        await switchToTab(page, spec.name);
        await assertMinTouchTarget(getQuickAddFab(page), `Quick Add FAB on ${spec.key}`);
      }
    });

    test('T1-F7-02: Quick Add (+) opens Quick Expense Bottom Sheet', async ({ page }) => {
      await gotoHomeReady(page);
      const dialog = await openQuickExpenseSheet(page);
      await expect(dialog).toContainText(/ghi chi tiêu|chi tiêu nhanh/i);
      await dismissDialog(page, 'escape');
    });

    test('T1-F7-03: Quick Expense Sheet opens from non-Overview tabs', async ({ page }) => {
      await gotoHomeReady(page);
      await switchToTab(page, TAB_SPECS[1].name);
      await openQuickExpenseSheet(page);
      await expect(getActiveDialog(page)).toContainText(/ghi chi tiêu|chi tiêu nhanh/i);
      await dismissDialog(page, 'escape');

      await switchToTab(page, TAB_SPECS[2].name);
      await openQuickExpenseSheet(page);
      await expect(getActiveDialog(page)).toContainText(/ghi chi tiêu|chi tiêu nhanh/i);
      await dismissDialog(page, 'escape');
    });

    test('T1-F7-04: Quick Expense Sheet renders Phase 4-ready fields', async ({ page }) => {
      await gotoHomeReady(page);
      const dialog = await openQuickExpenseSheet(page);

      const amountInput = dialog
        .getByLabel(/số tiền|tiền/i)
        .or(dialog.locator('input[inputmode="decimal"], input[inputmode="numeric"], input[type="number"]'))
        .first();
      await expect(amountInput).toBeVisible();

      for (const catRe of EXPENSE_CATEGORY_PATTERNS) {
        await expect(dialog.getByText(catRe).first()).toBeVisible();
      }

      const noteInput = dialog
        .getByLabel(/ghi chú/i)
        .or(dialog.getByPlaceholder(/ghi chú|mô tả/i))
        .first();
      await expect(noteInput).toBeVisible();
      await dismissDialog(page, 'escape');
    });

    test('T1-F7-05: Quick Expense Sheet accepts input and dismisses cleanly', async ({ page }) => {
      await gotoHomeReady(page);
      await switchToTab(page, TAB_SPECS[2].name);
      const dialog = await openQuickExpenseSheet(page);

      const amountInput = dialog
        .getByLabel(/số tiền|tiền/i)
        .or(dialog.locator('input[inputmode="decimal"], input[inputmode="numeric"], input[type="number"]'))
        .first();
      await amountInput.fill('120000');
      await expect(amountInput).toHaveValue(/120000|120\.000/);

      await dialog.getByRole('button', { name: /ăn uống/i }).or(dialog.getByText(/ăn uống/i)).first().click();

      const noteInput = dialog
        .getByLabel(/ghi chú/i)
        .or(dialog.getByPlaceholder(/ghi chú|mô tả/i))
        .first();
      await noteInput.fill('Cà phê');
      await expect(noteInput).toHaveValue('Cà phê');

      const closeBtn = dialog
        .getByRole('button', { name: /đóng|hủy|close/i })
        .or(dialog.locator('button[aria-label*="Đóng" i], button[aria-label*="Close" i]'))
        .first();
      await assertMinTouchTarget(closeBtn, 'QuickExpenseSheet Close button');
      await closeBtn.click();

      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await isTabActive(getNavTab(page, TAB_SPECS[2].name))).toBe(true);
    });
  });

  test.describe('F8: Budget, VND Format (tabular-nums) & Override Negative Checks', () => {
    test('T1-F8-01: Overview displays Total Budget, Total Spent and Remaining Balance in VND', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      const { spent, remaining, budget } = await readOverviewBudgetValues(page);
      expect(Number.isFinite(spent)).toBe(true);
      expect(Number.isFinite(remaining)).toBe(true);
      expect(Number.isFinite(budget)).toBe(true);
      expect(await getShell(page).innerText()).toMatch(/\d{1,3}(\.\d{3})*\s?₫/);
    });

    test('T1-F8-02: Math consistency Total Budget - Total Spent === Remaining Balance', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      const { spent, remaining, budget } = await readOverviewBudgetValues(page);
      expect(budget - spent).toBe(remaining);

      const progressBar = getShell(page).getByRole('progressbar').first();
      if ((await progressBar.count()) > 0) {
        const valRaw = await progressBar.getAttribute('aria-valuenow');
        if (valRaw !== null) {
          const val = Number(valRaw);
          expect(Number.isFinite(val)).toBe(true);
          expect(val).toBeGreaterThanOrEqual(0);
          expect(val).toBeLessThanOrEqual(100);
        }
      }
    });

    test('T1-F8-03: tabular-nums applied to currency amounts and dates/times', async ({ page }) => {
      await gotoHomeReady(page);
      await assertTabularNums(page);

      await switchToTab(page, TAB_SPECS[1].name);
      await assertTabularNums(page);

      await switchToTab(page, TAB_SPECS[3].name);
      await assertTabularNums(page);
    });

    test('T1-F8-04: NO foreign currency conversion UI anywhere (Override check)', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      await assertNoFxOrDailyAllowance(page);

      await switchToTab(page, TAB_SPECS[3].name);
      await assertNoFxOrDailyAllowance(page);

      await openNewTripSheet(page);
      await assertNoFxOrDailyAllowance(page);
      await dismissDialog(page, 'escape');

      await openQuickExpenseSheet(page);
      await assertNoFxOrDailyAllowance(page);
      await dismissDialog(page, 'escape');
    });

    test('T1-F8-05: NO Suggested Daily Allowance UI anywhere (Override check)', async ({ page }) => {
      await gotoHomeReady(page);
      await assertNoFxOrDailyAllowance(page);
      await switchToTab(page, TAB_SPECS[3].name);
      await assertNoFxOrDailyAllowance(page);
    });
  });
});

// ============================================================================
// TIER 2 — BOUNDARY & CORNER CASE MATRIX (40 TESTS = 5 x 8 FEATURE AREAS)
// ============================================================================

test.describe('Tier 2 — Boundary & Corner Cases', () => {
  test.describe('F1 Boundaries', () => {
    test('T2-F1-01: OS/Browser prefers-color-scheme: dark forced override resistance', async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: 'dark' });
      await gotoHomeReady(page);
      await assertLightModeAndContrast(page, '[data-testid="mobile-shell"]');
    });

    test('T2-F1-02: Forced prefers-contrast: more readability', async ({ page }) => {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-contrast', value: 'more' }],
      });
      await gotoHomeReady(page);
      await assertLightModeAndContrast(page, '[data-testid="mobile-shell"]');
    });

    test('T2-F1-03: Focus-visible ring visibility on Light Mode controls', async ({ page }) => {
      await gotoHomeReady(page);

      let sawHeader = false;
      let sawNav = false;
      let sawFab = false;
      const missingRings: string[] = [];

      for (let step = 0; step < 30; step++) {
        await page.keyboard.press('Tab');
        const info = await page.evaluate(() => {
          const active = document.activeElement as HTMLElement | null;
          if (!active || active === document.body) {
            return { isControl: false, inHeader: false, inNav: false, isFab: false, hasRing: false, desc: 'body' };
          }
          const inShell = active.closest('[data-testid="mobile-shell"]') !== null;
          const isFab = active.matches('button[aria-label*="Ghi chi tiêu nhanh" i]');
          if (!inShell && !isFab) {
            return { isControl: false, inHeader: false, inNav: false, isFab: false, hasRing: false, desc: active.tagName };
          }
          const st = getComputedStyle(active);
          const hasOutline = st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) > 0;
          const hasRingShadow = st.boxShadow !== 'none' && st.boxShadow !== '';
          return {
            isControl: true,
            inHeader: active.closest('header') !== null,
            inNav: active.closest('nav') !== null,
            isFab,
            hasRing: hasOutline || hasRingShadow,
            desc: `${active.tagName.toLowerCase()} "${(active.getAttribute('aria-label') || active.textContent || '').trim().slice(0, 30)}"`,
          };
        });

        if (info.isControl) {
          if (info.inHeader) sawHeader = true;
          if (info.inNav) sawNav = true;
          if (info.isFab) sawFab = true;
          if (!info.hasRing) {
            missingRings.push(info.desc);
          }
        }
        if (sawHeader && sawNav && sawFab) break;
      }

      expect(sawHeader, 'Tab navigation must reach TopHeader switcher').toBe(true);
      expect(sawNav, 'Tab navigation must reach BottomNav active tab').toBe(true);
      expect(sawFab, 'Tab navigation must reach Quick Add FAB').toBe(true);
      expect(missingRings, `Controls missing visible focus ring: ${JSON.stringify(missingRings)}`).toEqual([]);
    });

    test('T2-F1-04: Disabled and muted placeholder state readability on sheets and settings', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      await openNewTripSheet(page);
      await assertLightModeAndContrast(page, '[role="dialog"]');
      await dismissDialog(page, 'escape');

      await openQuickExpenseSheet(page);
      await assertLightModeAndContrast(page, '[role="dialog"]');
      await dismissDialog(page, 'escape');

      await switchToTab(page, TAB_SPECS[4].name);
      await assertLightModeAndContrast(page, '[data-testid="mobile-shell"]');
    });

    test('T2-F1-05: Over-budget warning state contrast in Light Mode', async ({ page }) => {
      await mutateSeededStoreAndReload(page, (ctx) => {
        const trip = ctx.trips.find((t) => t.id === ctx.activeTripId) ?? ctx.trips[0];
        trip.totalBudget = 1_000_000;
        const others = ctx.expenses.filter((e) => e.tripId !== trip.id);
        ctx.setExpenses([
          ...others,
          {
            id: 'exp-overbudget-1',
            tripId: trip.id,
            amount: 2_500_000,
            currency: 'VND',
            amountInBase: 2_500_000,
            category: 'hotel',
            date: trip.startDate,
            note: 'Khách sạn vượt ngân sách',
            createdAt: new Date().toISOString(),
          },
        ]);
      });

      await assertLightModeAndContrast(page, '[data-testid="mobile-shell"]');
      const { remaining } = await readOverviewBudgetValues(page);
      expect(remaining).toBeLessThan(0);
    });
  });

  test.describe('F2 Boundaries', () => {
    test('T2-F2-01: Narrow mobile (360x800) zero horizontal overflow across all 5 tabs', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await gotoHomeReady(page);
      for (const spec of TAB_SPECS) {
        await switchToTab(page, spec.name);
        await assertNoHorizontalOverflow(page);
        const shellBox = await getShell(page).boundingBox();
        expect(shellBox).not.toBeNull();
        expect(shellBox!.x + shellBox!.width).toBeLessThanOrEqual(360.5);
      }
    });

    test('T2-F2-02: Desktop (1280x800) fixed chrome strictly bounded within 430px', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await gotoHomeReady(page);
      await assertDesktopShellAndFixedChrome(page);
    });

    test('T2-F2-03: Desktop (1280x800) Bottom Sheets bounded within 430px', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await gotoHomeReady(page);

      await openTripSwitcher(page);
      await assertDialogContainedInShellOnDesktop(page);
      await dismissDialog(page, 'escape');

      await openNewTripSheet(page);
      await assertDialogContainedInShellOnDesktop(page);
      await dismissDialog(page, 'escape');

      await openQuickExpenseSheet(page);
      await assertDialogContainedInShellOnDesktop(page);
      await dismissDialog(page, 'escape');
    });

    test('T2-F2-04: Bottom-bar scroll clearance on every tab (390x844 and 360x800)', async ({
      page,
    }) => {
      for (const vp of [
        { width: 390, height: 844 },
        { width: 360, height: 800 },
      ]) {
        await page.setViewportSize(vp);
        await gotoHomeReady(page);
        for (const spec of TAB_SPECS) {
          await switchToTab(page, spec.name);
          await assertBottomBarScrollClearance(page);
        }
      }
    });

    test('T2-F2-05: Touch targets >= 44x44px on ALL sheet controls and secondary triggers', async ({
      page,
    }) => {
      await gotoHomeReady(page);

      await openTripSwitcher(page);
      await assertOpenDialogTouchTargets(page);
      await dismissDialog(page, 'escape');

      await openNewTripSheet(page);
      await assertOpenDialogTouchTargets(page);
      await dismissDialog(page, 'escape');

      await openQuickExpenseSheet(page);
      await assertOpenDialogTouchTargets(page);
      await dismissDialog(page, 'escape');

      await switchToTab(page, TAB_SPECS[4].name);
      const settingsButtons = getShell(page).locator('main button:visible');
      const count = await settingsButtons.count();
      for (let i = 0; i < count; i++) {
        await assertMinTouchTarget(settingsButtons.nth(i), `Settings button #${i}`);
      }
    });
  });

  test.describe('F3 Boundaries', () => {
    test('T2-F3-01: Long trip title and destination truncation without breaking 360x800 header', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await mutateSeededStoreAndReload(page, (ctx) => {
        const trip = ctx.trips.find((t) => t.id === ctx.activeTripId) ?? ctx.trips[0];
        trip.title =
          'Chuyến đi khám phá cao nguyên Lâm Viên Đà Lạt mùa hoa dã quỳ nở rộ tuyệt đẹp suốt cả tuần lễ dài';
        trip.destination =
          'Thành phố Đà Lạt, Tỉnh Lâm Đồng, Cao nguyên Trung Phần Việt Nam';
      });

      const headerBox = await getHeader(page).boundingBox();
      expect(headerBox).not.toBeNull();
      expect(headerBox!.width).toBeLessThanOrEqual(360.5);
      await assertNoHorizontalOverflow(page);
      await assertMinTouchTarget(getTripSwitcherTrigger(page), 'Header switcher under long title');
    });

    test('T2-F3-02: Network offline event does NOT spawn a network badge in Top Header', async ({
      page,
      context,
    }) => {
      await gotoHomeReady(page);
      await context.setOffline(true);
      await page.evaluate(() => window.dispatchEvent(new Event('offline')));
      await assertNoNetworkBadgeInHeader(page);
      await switchToTab(page, TAB_SPECS[1].name);
      await assertNoNetworkBadgeInHeader(page);
      await context.setOffline(false);
    });

    test('T2-F3-03: Header remains bounded and usable when scrolling long tab content', async ({
      page,
    }) => {
      await mutateSeededStoreAndReload(page, (ctx) => {
        const trip = ctx.trips.find((t) => t.id === ctx.activeTripId) ?? ctx.trips[0];
        const extraExpenses = Array.from({ length: 18 }, (_, idx) => ({
          id: `exp-scroll-${idx}`,
          tripId: trip.id,
          amount: 50_000 + idx * 10_000,
          currency: 'VND',
          amountInBase: 50_000 + idx * 10_000,
          category: 'food' as const,
          date: trip.startDate,
          note: `Món ăn Đà Lạt #${idx + 1}`,
          createdAt: new Date().toISOString(),
        }));
        ctx.setExpenses([...ctx.expenses, ...extraExpenses]);
      });

      await switchToTab(page, TAB_SPECS[3].name);
      await page.evaluate(() => {
        window.scrollTo(0, 400);
        const main = document.querySelector('main');
        if (main) main.scrollTop = 400;
      });
      const headerBox = await getHeader(page).boundingBox();
      expect(headerBox).not.toBeNull();
      expect(headerBox!.width).toBeLessThanOrEqual(430.5);
      await expect(getTripSwitcherTrigger(page)).toBeVisible();
    });

    test('T2-F3-04: Header handles single-day (startDate === endDate) trip cleanly', async ({
      page,
    }) => {
      await mutateSeededStoreAndReload(page, (ctx) => {
        const trip = ctx.trips.find((t) => t.id === ctx.activeTripId) ?? ctx.trips[0];
        trip.startDate = '2026-06-01';
        trip.endDate = '2026-06-01';
      });

      const headerText = await getHeader(page).innerText();
      expect(headerText).not.toMatch(/NaN|Invalid Date|--\/--\/----/i);
      expect(headerText).toMatch(/01\/06/);
    });

    test('T2-F3-05: Header graceful fallback on malformed date strings in storage', async ({
      page,
    }) => {
      const errors = attachErrorListeners(page);
      await mutateSeededStoreAndReload(page, (ctx) => {
        const trip = ctx.trips.find((t) => t.id === ctx.activeTripId) ?? ctx.trips[0];
        trip.startDate = 'invalid-date';
        trip.endDate = '';
      });

      const headerText = await getHeader(page).innerText();
      expect(headerText).not.toMatch(/NaN|Invalid Date|undefined/i);
      expect(errors.pageErrors).toEqual([]);
    });
  });

  test.describe('F4 Boundaries', () => {
    test('T2-F4-01: Active trip selection persists across full page reload (localStorage)', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      const { previousHeader, nextHeader } = await switchToNonActiveTrip(page);
      expect(nextHeader).not.toBe(previousHeader);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(getHeader(page)).toBeVisible();
      expect((await getHeader(page).innerText()).trim()).toBe(nextHeader);
    });

    test('T2-F4-02: Empty localStorage initializes Dalat Seed Data cleanly', async ({ page }) => {
      const errors = attachErrorListeners(page);
      await gotoHomeReady(page);
      await page.evaluate(() => window.localStorage.clear());
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(getHeader(page)).toContainText(/đà lạt/i);

      const switcher = await openTripSwitcher(page);
      const trips = await getSwitcherTripButtons(switcher);
      expect(trips.length).toBeGreaterThanOrEqual(2);
      await dismissDialog(page, 'escape');
      expect(errors.pageErrors).toEqual([]);
      expect(errors.consoleErrors).toEqual([]);
    });

    test('T2-F4-03: Corrupt JSON in localStorage recovers safely to Seed Data', async ({
      page,
    }) => {
      const errors = attachErrorListeners(page);
      await seedCorruptStore(page);
      await gotoHomeReady(page);

      await expect(getHeader(page)).toContainText(/đà lạt/i);
      const switcher = await openTripSwitcher(page);
      const trips = await getSwitcherTripButtons(switcher);
      expect(trips.length).toBeGreaterThanOrEqual(2);
      await dismissDialog(page, 'escape');
      expect(errors.pageErrors).toEqual([]);
    });

    test('T2-F4-04: Valid custom localStorage state is NOT overwritten by Seed Data on reload', async ({
      page,
    }) => {
      await mutateSeededStoreAndReload(page, (ctx) => {
        expect(ctx.trips.length).toBeGreaterThanOrEqual(2);
        const secondTrip = ctx.trips.find((t) => t.id !== ctx.activeTripId) ?? ctx.trips[1];
        secondTrip.title = 'Hành trình tùy chỉnh 2026';
        ctx.setActiveTripId(secondTrip.id);
      });

      await expect(getHeader(page)).toContainText('Hành trình tùy chỉnh 2026');
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(getHeader(page)).toContainText('Hành trình tùy chỉnh 2026');
    });

    test('T2-F4-05: Trip Switcher closes on Escape key and backdrop tap without changing active trip', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      const initialHeader = (await getHeader(page).innerText()).trim();

      await openTripSwitcher(page);
      await dismissDialog(page, 'escape');
      expect((await getHeader(page).innerText()).trim()).toBe(initialHeader);

      await openTripSwitcher(page);
      await dismissDialog(page, 'backdrop');
      expect((await getHeader(page).innerText()).trim()).toBe(initialHeader);
    });
  });

  test.describe('F5 Boundaries', () => {
    test('T2-F5-01: Narrow 360x800 Bottom Nav 5-tab labels have zero overlap and zero horizontal overflow', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await gotoHomeReady(page);

      const boxes: Array<{ x: number; y: number; width: number; height: number }> = [];
      for (const spec of TAB_SPECS) {
        const tab = getNavTab(page, spec.name);
        await expect(tab).toBeVisible();
        const box = await tab.boundingBox();
        expect(box).not.toBeNull();
        boxes.push(box!);
      }

      for (let i = 0; i < boxes.length - 1; i++) {
        expect(boxes[i].x + boxes[i].width).toBeLessThanOrEqual(boxes[i + 1].x + 1);
      }
      await assertNoHorizontalOverflow(page);
    });

    test('T2-F5-02: Quick Add (+) FAB does not block clicking any of the 5 Bottom Nav tabs', async ({
      page,
    }) => {
      for (const vp of [
        { width: 390, height: 844 },
        { width: 360, height: 800 },
      ]) {
        await page.setViewportSize(vp);
        await gotoHomeReady(page);
        for (const spec of TAB_SPECS) {
          await switchToTab(page, spec.name);
          expect(await page.getByRole('dialog').count()).toBe(0);
        }
      }
    });

    test('T2-F5-03: Rapid sequential tab switching causes zero console errors or stale state', async ({
      page,
    }) => {
      const errors = attachErrorListeners(page);
      await gotoHomeReady(page);

      const sequence = [0, 4, 1, 3, 2, 0, 3, 1, 4, 2];
      for (const idx of sequence) {
        await getNavTab(page, TAB_SPECS[idx].name).click();
      }
      await expect
        .poll(() => isTabActive(getNavTab(page, TAB_SPECS[2].name)))
        .toBe(true);
      expect(errors.pageErrors).toEqual([]);
      expect(errors.consoleErrors).toEqual([]);
    });

    test('T2-F5-04: Empty-data trip renders clean empty states across tabs without crash', async ({
      page,
    }) => {
      const errors = attachErrorListeners(page);
      await mutateSeededStoreAndReload(page, (ctx) => {
        const trip = ctx.trips.find((t) => t.id === ctx.activeTripId) ?? ctx.trips[0];
        ctx.setExpenses(ctx.expenses.filter((e) => e.tripId !== trip.id));
        ctx.setItinerary(ctx.itinerary.filter((i) => i.tripId !== trip.id));
        ctx.setPlaces(ctx.places.filter((p) => p.tripId !== trip.id));
      });

      for (const spec of TAB_SPECS.slice(0, 4)) {
        await switchToTab(page, spec.name);
        const text = await getShell(page).innerText();
        expect(text).not.toMatch(/NaN|undefined|null/i);
      }
      expect(errors.pageErrors).toEqual([]);
    });

    test('T2-F5-05: Keyboard navigation across Bottom Nav switches tabs accessibly', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      const firstTab = getNavTab(page, TAB_SPECS[0].name);
      const secondTab = getNavTab(page, TAB_SPECS[1].name);
      await firstTab.focus();
      await page.keyboard.press('ArrowRight');

      if (!(await isTabActive(secondTab))) {
        const secondFocused = await secondTab.evaluate((el) => el === document.activeElement);
        if (secondFocused) {
          await page.keyboard.press('Enter');
          if (!(await isTabActive(secondTab))) {
            await page.keyboard.press('Space');
          }
        } else {
          // Fallback for plain <button> nav without roving tabIndex / ArrowRight handler
          await firstTab.focus();
          await page.keyboard.press('Tab');
          if (await secondTab.evaluate((el) => el === document.activeElement)) {
            await page.keyboard.press('Enter');
          }
        }
      }

      await expect.poll(() => isTabActive(secondTab)).toBe(true);
    });
  });

  test.describe('F6 Boundaries (Scaffold)', () => {
    test('T2-F6-01: New Trip Sheet fits within 360x800 with zero horizontal overflow', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await gotoHomeReady(page);
      const dialog = await openNewTripSheet(page);
      const box = await dialog.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeLessThanOrEqual(360.5);
      await assertNoHorizontalOverflow(page);
      await dismissDialog(page, 'escape');
    });

    test('T2-F6-02: New Trip Sheet dismisses via Escape key', async ({ page }) => {
      await gotoHomeReady(page);
      await openNewTripSheet(page);
      await dismissDialog(page, 'escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await switchToTab(page, TAB_SPECS[1].name);
    });

    test('T2-F6-03: New Trip Sheet dismisses via backdrop tap', async ({ page }) => {
      await gotoHomeReady(page);
      await openNewTripSheet(page);
      await dismissDialog(page, 'backdrop');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });

    test('T2-F6-04: New Trip Sheet handles empty submit / Phase 3 scaffold action safely', async ({
      page,
    }) => {
      const errors = attachErrorListeners(page);
      await gotoHomeReady(page);
      const initialHeader = (await getHeader(page).innerText()).trim();
      const dialog = await openNewTripSheet(page);

      const submitBtn = dialog
        .locator('button[type="submit"]')
        .or(dialog.getByRole('button', { name: /lưu|tạo chuyến đi|xác nhận|giai đoạn 4/i }))
        .first();
      if ((await submitBtn.count()) > 0 && (await submitBtn.isVisible())) {
        if (await submitBtn.isEnabled()) {
          await submitBtn.click();
        } else {
          await expect(submitBtn).toBeDisabled();
        }
      }

      if ((await page.getByRole('dialog').count()) > 0) {
        await dismissDialog(page, 'escape');
      }
      expect((await getHeader(page).innerText()).trim()).toBe(initialHeader);
      expect(errors.pageErrors).toEqual([]);
    });

    test('T2-F6-05: Re-opening New Trip Sheet repeatedly remains responsive', async ({ page }) => {
      await gotoHomeReady(page);
      for (let i = 0; i < 3; i++) {
        const dialog = await openNewTripSheet(page);
        await expect(getNewTripFields(dialog).title).toBeVisible();
        await dismissDialog(page, 'escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
    });
  });

  test.describe('F7 Boundaries (Scaffold)', () => {
    test('T2-F7-01: Quick Expense Sheet fits within 360x800 with all 6 categories reachable', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await gotoHomeReady(page);
      const dialog = await openQuickExpenseSheet(page);
      const box = await dialog.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeLessThanOrEqual(360.5);
      await assertNoHorizontalOverflow(page);

      for (const catRe of EXPENSE_CATEGORY_PATTERNS) {
        const catEl = dialog.getByRole('button', { name: catRe }).or(dialog.getByText(catRe)).first();
        await catEl.scrollIntoViewIfNeeded();
        await expect(catEl).toBeVisible();
      }
      await dismissDialog(page, 'escape');
    });

    test('T2-F7-02: Quick Expense amount input sets numeric/decimal inputMode for mobile keypad', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      const dialog = await openQuickExpenseSheet(page);
      const amountInput = dialog
        .getByLabel(/số tiền|tiền/i)
        .or(dialog.locator('input[inputmode="decimal"], input[inputmode="numeric"], input[type="number"]'))
        .first();
      await expect(amountInput).toBeVisible();

      const attrs = await amountInput.evaluate((el) => ({
        inputMode: el.getAttribute('inputmode') ?? '',
        type: el.getAttribute('type') ?? '',
      }));
      expect(
        attrs.inputMode === 'decimal' ||
          attrs.inputMode === 'numeric' ||
          attrs.type === 'number'
      ).toBe(true);

      await amountInput.fill('95000');
      await expect(amountInput).toHaveValue(/95000|95\.000/);
      await dismissDialog(page, 'escape');
    });

    test('T2-F7-03: Quick Expense Sheet dismisses cleanly via Escape and backdrop tap', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      await openQuickExpenseSheet(page);
      await dismissDialog(page, 'escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);

      await openQuickExpenseSheet(page);
      await dismissDialog(page, 'backdrop');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });

    test('T2-F7-04: Quick Expense Sheet handles empty/zero/negative amount safely', async ({
      page,
    }) => {
      const errors = attachErrorListeners(page);
      await gotoHomeReady(page);
      let dialog = await openQuickExpenseSheet(page);

      for (const sample of ['', '0', '-5000']) {
        if ((await page.getByRole('dialog').count()) === 0) {
          dialog = await openQuickExpenseSheet(page);
        }
        const amountInput = dialog
          .getByLabel(/số tiền|tiền/i)
          .or(dialog.locator('input[inputmode="decimal"], input[inputmode="numeric"], input[type="number"]'))
          .first();
        await amountInput.fill(sample);
        const submitBtn = dialog
          .locator('button[type="submit"]')
          .or(dialog.getByRole('button', { name: /lưu|ghi chi tiêu|xác nhận/i }))
          .first();
        if ((await submitBtn.count()) > 0 && (await submitBtn.isVisible()) && (await submitBtn.isEnabled())) {
          await submitBtn.click();
        }
      }

      if ((await page.getByRole('dialog').count()) > 0) {
        await dismissDialog(page, 'escape');
      }
      expect(await getShell(page).innerText()).not.toMatch(/NaN/);
      await switchToTab(page, TAB_SPECS[3].name);
      expect(await getShell(page).innerText()).not.toMatch(/NaN/);
      expect(errors.pageErrors).toEqual([]);
    });

    test('T2-F7-05: Quick Expense Sheet stays strictly free of FX conversion inputs', async ({
      page,
    }) => {
      await gotoHomeReady(page);
      const dialog = await openQuickExpenseSheet(page);
      const text = await dialog.innerText();
      expect(text).not.toMatch(/tỷ giá|quy đổi|exchange\s*rate|ngoại tệ/i);
      expect(text).not.toMatch(/\b(USD|JPY|EUR|THB|KRW|SGD)\b/);
      await dismissDialog(page, 'escape');
    });
  });

  test.describe('F8 Boundaries', () => {
    test('T2-F8-01: Zero expenses boundary (totalSpent = 0, remaining = totalBudget)', async ({
      page,
    }) => {
      await mutateSeededStoreAndReload(page, (ctx) => {
        const trip = ctx.trips.find((t) => t.id === ctx.activeTripId) ?? ctx.trips[0];
        trip.totalBudget = 5_000_000;
        ctx.setExpenses(ctx.expenses.filter((e) => e.tripId !== trip.id));
      });

      const { spent, remaining, budget } = await readOverviewBudgetValues(page);
      expect(spent).toBe(0);
      expect(budget).toBe(5_000_000);
      expect(remaining).toBe(5_000_000);
      expect(await getShell(page).innerText()).not.toMatch(/NaN/);
    });

    test('T2-F8-02: Over-budget boundary preserves negative Remaining Balance', async ({
      page,
    }) => {
      await mutateSeededStoreAndReload(page, (ctx) => {
        const trip = ctx.trips.find((t) => t.id === ctx.activeTripId) ?? ctx.trips[0];
        trip.totalBudget = 3_000_000;
        const others = ctx.expenses.filter((e) => e.tripId !== trip.id);
        ctx.setExpenses([
          ...others,
          {
            id: 'exp-neg-1',
            tripId: trip.id,
            amount: 2_000_000,
            currency: 'VND',
            amountInBase: 2_000_000,
            category: 'hotel',
            date: trip.startDate,
            createdAt: new Date().toISOString(),
          },
          {
            id: 'exp-neg-2',
            tripId: trip.id,
            amount: 1_500_000,
            currency: 'VND',
            amountInBase: 1_500_000,
            category: 'food',
            date: trip.startDate,
            createdAt: new Date().toISOString(),
          },
        ]);
      });

      const { spent, remaining, budget } = await readOverviewBudgetValues(page);
      expect(budget).toBe(3_000_000);
      expect(spent).toBe(3_500_000);
      expect(remaining).toBe(-500_000);
    });

    test('T2-F8-03: Zero budget boundary (totalBudget = 0) causes zero NaN', async ({ page }) => {
      await mutateSeededStoreAndReload(page, (ctx) => {
        const trip = ctx.trips.find((t) => t.id === ctx.activeTripId) ?? ctx.trips[0];
        trip.totalBudget = 0;
        ctx.setExpenses(ctx.expenses.filter((e) => e.tripId !== trip.id));
      });

      const text = await getShell(page).innerText();
      expect(text).not.toMatch(/NaN|Infinity/i);

      const progressBar = getShell(page).getByRole('progressbar').first();
      if ((await progressBar.count()) > 0) {
        const valRaw = await progressBar.getAttribute('aria-valuenow');
        if (valRaw !== null) {
          const val = Number(valRaw);
          expect(Number.isFinite(val)).toBe(true);
          expect(val).toBeGreaterThanOrEqual(0);
          expect(val).toBeLessThanOrEqual(100);
        }
      }
    });

    test('T2-F8-04: Large VND amount (>= 100.000.000 d) formats with tabular-nums and zero overflow', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await mutateSeededStoreAndReload(page, (ctx) => {
        const trip = ctx.trips.find((t) => t.id === ctx.activeTripId) ?? ctx.trips[0];
        trip.totalBudget = 250_000_000;
        const others = ctx.expenses.filter((e) => e.tripId !== trip.id);
        ctx.setExpenses([
          ...others,
          {
            id: 'exp-large-1',
            tripId: trip.id,
            amount: 125_500_000,
            currency: 'VND',
            amountInBase: 125_500_000,
            category: 'other',
            date: trip.startDate,
            createdAt: new Date().toISOString(),
          },
        ]);
      });

      const { spent, remaining, budget } = await readOverviewBudgetValues(page);
      expect(budget).toBe(250_000_000);
      expect(spent).toBe(125_500_000);
      expect(remaining).toBe(124_500_000);
      await assertTabularNums(page);
      await assertNoHorizontalOverflow(page);
    });

    test('T2-F8-05: Multi-trip expense isolation in UI totals', async ({ page }) => {
      let tripBTitle = '';
      await mutateSeededStoreAndReload(page, (ctx) => {
        expect(ctx.trips.length).toBeGreaterThanOrEqual(2);
        const tripA = ctx.trips[0];
        const tripB = ctx.trips[1];
        tripBTitle = tripB.title;
        tripA.totalBudget = 4_000_000;
        tripB.totalBudget = 8_000_000;
        ctx.setActiveTripId(tripA.id);
        ctx.setExpenses([
          {
            id: 'iso-a-1',
            tripId: tripA.id,
            amount: 1_000_000,
            currency: 'VND',
            amountInBase: 1_000_000,
            category: 'food',
            date: tripA.startDate,
            createdAt: new Date().toISOString(),
          },
          {
            id: 'iso-b-1',
            tripId: tripB.id,
            amount: 2_500_000,
            currency: 'VND',
            amountInBase: 2_500_000,
            category: 'hotel',
            date: tripB.startDate,
            createdAt: new Date().toISOString(),
          },
        ]);
      });

      const aVals = await readOverviewBudgetValues(page);
      expect(aVals.spent).toBe(1_000_000);
      expect(aVals.remaining).toBe(3_000_000);

      const switcher = await openTripSwitcher(page);
      const tripButtons = await getSwitcherTripButtons(switcher);
      let tripBBtn: Locator | null = null;
      for (const btn of tripButtons) {
        const text = (await btn.innerText()).trim();
        if (text.includes(tripBTitle)) {
          tripBBtn = btn;
          break;
        }
      }
      expect(tripBBtn).not.toBeNull();
      await tripBBtn!.click();
      if ((await page.getByRole('dialog').count()) > 0) {
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
      await expect(getHeader(page)).toContainText(tripBTitle);

      const bVals = await readOverviewBudgetValues(page);
      expect(bVals.spent).toBe(2_500_000);
      expect(bVals.remaining).toBe(5_500_000);
    });
  });
});

// ============================================================================
// TIER 3 — CROSS-FEATURE PAIRWISE COMBINATION MATRIX (12 TESTS)
// ============================================================================

test.describe('Tier 3 — Cross-Feature Pairwise Combinations', () => {
  test('T3-01: Trip Switcher x 5 Tabs keeps tab coherence and updates tab content', async ({
    page,
  }) => {
    await gotoHomeReady(page);
    await switchToTab(page, TAB_SPECS[3].name);
    const beforeExpensesText = (await (await getMainContent(page)).innerText()).trim();

    await switchToNonActiveTrip(page);
    expect(await isTabActive(getNavTab(page, TAB_SPECS[3].name))).toBe(true);
    const afterExpensesText = (await (await getMainContent(page)).innerText()).trim();
    expect(afterExpensesText).not.toBe(beforeExpensesText);
  });

  test('T3-02: 5 Tabs x Quick Add (+) Sheet preserves active tab after dismissal', async ({
    page,
  }) => {
    await gotoHomeReady(page);

    await switchToTab(page, TAB_SPECS[2].name);
    const d1 = await openQuickExpenseSheet(page);
    await d1.getByRole('button', { name: /ăn uống/i }).or(d1.getByText(/ăn uống/i)).first().click();
    await dismissDialog(page, 'close');
    expect(await isTabActive(getNavTab(page, TAB_SPECS[2].name))).toBe(true);

    await switchToTab(page, TAB_SPECS[1].name);
    await openQuickExpenseSheet(page);
    await dismissDialog(page, 'escape');
    expect(await isTabActive(getNavTab(page, TAB_SPECS[1].name))).toBe(true);
  });

  test('T3-03: Trip Switcher x New Trip Sheet transitions cleanly without stacked modal lock', async ({
    page,
  }) => {
    await gotoHomeReady(page);
    const initialHeader = (await getHeader(page).innerText()).trim();

    const switcher = await openTripSwitcher(page);
    const createTripCta = switcher.getByRole('button', { name: /tạo chuyến đi mới/i }).first();
    await expect(createTripCta).toBeVisible();
    await createTripCta.click();

    const dialog = getActiveDialog(page);
    await expect(
      dialog
        .getByLabel(/tên chuyến đi/i)
        .or(dialog.getByPlaceholder(/tên chuyến đi|đà lạt/i))
        .or(dialog.getByRole('heading', { name: /tạo chuyến đi|chuyến đi mới/i }))
        .first()
    ).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await dismissDialog(page, 'close');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    expect((await getHeader(page).innerText()).trim()).toBe(initialHeader);
    await switchToTab(page, TAB_SPECS[3].name);
    expect(await isTabActive(getNavTab(page, TAB_SPECS[3].name))).toBe(true);
  });

  test('T3-04: Trip Switcher x Budget/Format x Reload persistence', async ({ page }) => {
    await gotoHomeReady(page);
    const { nextHeader } = await switchToNonActiveTrip(page);
    const trip2Values = await readOverviewBudgetValues(page);
    await assertTabularNums(page);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(getHeader(page)).toBeVisible();
    expect((await getHeader(page).innerText()).trim()).toBe(nextHeader);
    expect(await readOverviewBudgetValues(page)).toEqual(trip2Values);
    await assertTabularNums(page);
  });

  test('T3-05: 360px Mobile x 5 Tabs x Scroll Clearance and touch targets', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await gotoHomeReady(page);

    await assertShellTouchTargets(page);
    for (const spec of TAB_SPECS) {
      await switchToTab(page, spec.name);
      await assertNoHorizontalOverflow(page);
      await assertBottomBarScrollClearance(page);
    }
  });

  test('T3-06: 1280px Desktop x Sheets x Light Mode containment', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await gotoHomeReady(page);

    await openNewTripSheet(page);
    await assertDialogContainedInShellOnDesktop(page);
    await assertLightModeAndContrast(page, '[role="dialog"]');
    await dismissDialog(page, 'escape');

    await openQuickExpenseSheet(page);
    await assertDialogContainedInShellOnDesktop(page);
    await assertLightModeAndContrast(page, '[role="dialog"]');
    await dismissDialog(page, 'escape');
  });

  test('T3-07: Header NO Network Badge x Trip Switcher x Offline Mode', async ({
    page,
    context,
  }) => {
    const errors = attachErrorListeners(page);
    await gotoHomeReady(page);
    await context.setOffline(true);

    await assertNoNetworkBadgeInHeader(page);
    await switchToNonActiveTrip(page);
    await assertNoNetworkBadgeInHeader(page);
    for (const spec of TAB_SPECS) {
      await switchToTab(page, spec.name);
      await assertNoNetworkBadgeInHeader(page);
    }

    await context.setOffline(false);
    expect(errors.pageErrors).toEqual([]);
  });

  test('T3-08: prefers-color-scheme: dark x 5 Tabs x QuickExpenseSheet stays Light Mode', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await gotoHomeReady(page);

    for (const spec of TAB_SPECS) {
      await switchToTab(page, spec.name);
      await assertLightModeAndContrast(page, '[data-testid="mobile-shell"]');
    }

    await openQuickExpenseSheet(page);
    await assertLightModeAndContrast(page, '[role="dialog"]');
    await dismissDialog(page, 'escape');
  });

  test('T3-09: Corrupt Storage Recovery x Header x Budget math & overrides', async ({ page }) => {
    const errors = attachErrorListeners(page);
    await seedCorruptStore(page);
    await gotoHomeReady(page);

    await expect(getHeader(page)).toContainText(/đà lạt/i);
    const { spent, remaining, budget } = await readOverviewBudgetValues(page);
    expect(budget - spent).toBe(remaining);
    await assertNoFxOrDailyAllowance(page);
    expect(errors.pageErrors).toEqual([]);
  });

  test('T3-10: Settings/Backup Reset x Trip Switcher restores default Dalat Seed Data', async ({
    page,
  }) => {
    await gotoHomeReady(page);
    const initialHeader = (await getHeader(page).innerText()).trim();
    const { nextHeader } = await switchToNonActiveTrip(page);
    expect(nextHeader).not.toBe(initialHeader);

    await switchToTab(page, TAB_SPECS[4].name);
    const resetBtn = getShell(page)
      .getByRole('button', { name: /khôi phục|reset|dữ liệu mẫu/i })
      .first();

    if ((await resetBtn.count()) > 0 && (await resetBtn.isVisible())) {
      await resetBtn.click();
      // Handle optional confirmation dialog if present
      if ((await page.getByRole('dialog').count()) > 0) {
        const confirmBtn = getActiveDialog(page)
          .getByRole('button', { name: /xác nhận|đồng ý|khôi phục|reset/i })
          .first();
        if ((await confirmBtn.count()) > 0 && (await confirmBtn.isVisible())) {
          await confirmBtn.click();
        }
      }
    } else {
      await page.evaluate((key: string) => window.localStorage.removeItem(key), STORE_KEY);
      await page.reload({ waitUntil: 'domcontentloaded' });
    }

    await expect
      .poll(async () => (await getHeader(page).innerText()).trim(), { timeout: 5000 })
      .toBe(initialHeader);
    await expect(getHeader(page)).toContainText(/đà lạt/i);
    const switcher = await openTripSwitcher(page);
    expect((await getSwitcherTripButtons(switcher)).length).toBeGreaterThanOrEqual(2);
    await dismissDialog(page, 'escape');
  });

  test('T3-11: Long Trip Title x 5 Tab Switch x Quick Add FAB on 360x800', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mutateSeededStoreAndReload(page, (ctx) => {
      const trip = ctx.trips.find((t) => t.id === ctx.activeTripId) ?? ctx.trips[0];
      trip.title =
        'Hành trình khám phá Đà Lạt mộng mơ sương mù ngàn thông kéo dài suốt mùa lễ hội hoa';
    });

    for (const spec of TAB_SPECS) {
      await switchToTab(page, spec.name);
      await assertNoHorizontalOverflow(page);
      await assertShellTouchTargets(page);
    }

    await openQuickExpenseSheet(page);
    await assertNoHorizontalOverflow(page);
    await dismissDialog(page, 'escape');
  });

  test('T3-12: Trip Switch x Quick Add Sheet x VND-Only Negative Checks', async ({ page }) => {
    await gotoHomeReady(page);
    await switchToNonActiveTrip(page);
    await switchToTab(page, TAB_SPECS[3].name);
    await assertNoFxOrDailyAllowance(page);
    await assertTabularNums(page);

    await openQuickExpenseSheet(page);
    await assertNoFxOrDailyAllowance(page);
    await dismissDialog(page, 'escape');
  });
});

// ============================================================================
// TIER 4 — REAL-WORLD APPLICATION SCENARIOS (6 END-TO-END JOURNEYS)
// ============================================================================

test.describe('Tier 4 — Real-World Application Scenarios', () => {
  test('T4-01: Traveler First Launch & Dalat Exploration (390x844)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = attachErrorListeners(page);

    await gotoHomeReady(page);
    await assertLightModeAndContrast(page, '[data-testid="mobile-shell"]');
    await expect(getHeader(page)).toContainText(/đà lạt/i);
    await assertNoNetworkBadgeInHeader(page);

    const { spent, remaining, budget } = await readOverviewBudgetValues(page);
    expect(budget - spent).toBe(remaining);
    await assertTabularNums(page);
    await assertNoFxOrDailyAllowance(page);
    await assertBottomBarScrollClearance(page);

    for (const spec of TAB_SPECS.slice(1)) {
      await switchToTab(page, spec.name);
      await assertNoHorizontalOverflow(page);
    }
    expect(errors.pageErrors).toEqual([]);
  });

  test('T4-02: Quick Expense Check While Walking in Dalat Thumb-Zone (390x844)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoHomeReady(page);

    await switchToTab(page, TAB_SPECS[2].name);
    await assertMinTouchTarget(getQuickAddFab(page), 'Thumb-zone Quick Add FAB');
    const dialog = await openQuickExpenseSheet(page);

    const amountInput = dialog
      .getByLabel(/số tiền|tiền/i)
      .or(dialog.locator('input[inputmode="decimal"], input[inputmode="numeric"], input[type="number"]'))
      .first();
    await amountInput.fill('65000');

    await dialog.getByRole('button', { name: /ăn uống/i }).or(dialog.getByText(/ăn uống/i)).first().click();

    const noteInput = dialog
      .getByLabel(/ghi chú/i)
      .or(dialog.getByPlaceholder(/ghi chú|mô tả/i))
      .first();
    await noteInput.fill('Bánh mì xíu mại');

    await dismissDialog(page, 'close');
    expect(await isTabActive(getNavTab(page, TAB_SPECS[2].name))).toBe(true);
    await expect(getHeader(page)).toContainText(/đà lạt/i);
    await assertShellTouchTargets(page);
  });

  test('T4-03: Switching Between Two Trips & Offline Reload Persistence (390x844)', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = attachErrorListeners(page);
    await gotoHomeReady(page);

    const { nextHeader } = await switchToNonActiveTrip(page);
    const secondBudget = await readOverviewBudgetValues(page);
    expect(secondBudget.budget - secondBudget.spent).toBe(secondBudget.remaining);

    await context.setOffline(true);
    await switchToTab(page, TAB_SPECS[1].name);
    await switchToTab(page, TAB_SPECS[3].name);
    await assertNoNetworkBadgeInHeader(page);
    await context.setOffline(false);

    await page.reload({ waitUntil: 'domcontentloaded' });
    expect((await getHeader(page).innerText()).trim()).toBe(nextHeader);
    expect(errors.pageErrors).toEqual([]);
  });

  test('T4-04: Planning a Future Trip via New Trip Sheet Scaffold (360x800)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await gotoHomeReady(page);

    const dialog = await openNewTripSheet(page);
    const dialogBox = await dialog.boundingBox();
    expect(dialogBox).not.toBeNull();
    expect(dialogBox!.width).toBeLessThanOrEqual(360.5);
    await assertNoHorizontalOverflow(page);

    const fields = getNewTripFields(dialog);
    await fields.title.fill('Sapa Mùa Thu');
    await fields.destination.fill('Lào Cai');
    await fields.budget.fill('6000000');

    await expect(fields.title).toHaveValue('Sapa Mùa Thu');
    await expect(fields.destination).toHaveValue('Lào Cai');

    await dismissDialog(page, 'escape');
    await switchToTab(page, TAB_SPECS[4].name);
    await assertNoHorizontalOverflow(page);
    await assertBottomBarScrollClearance(page);
  });

  test('T4-05: Desktop Trip Review, Dark OS Resistance & Sheet Containment (1280x800)', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await gotoHomeReady(page);

    await assertLightModeAndContrast(page, '[data-testid="mobile-shell"]');
    await assertDesktopShellAndFixedChrome(page);

    await switchToTab(page, TAB_SPECS[1].name);
    await switchToTab(page, TAB_SPECS[3].name);

    await openTripSwitcher(page);
    await assertDialogContainedInShellOnDesktop(page);
    await dismissDialog(page, 'escape');

    await openNewTripSheet(page);
    await assertDialogContainedInShellOnDesktop(page);
    await dismissDialog(page, 'escape');

    await openQuickExpenseSheet(page);
    await assertDialogContainedInShellOnDesktop(page);
    await dismissDialog(page, 'escape');
  });

  test('T4-06: Corrupt Storage Recovery & Full Multi-Trip Audit Journey (390x844)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = attachErrorListeners(page);

    await seedCorruptStore(page);
    await gotoHomeReady(page);
    await expect(getHeader(page)).toContainText(/đà lạt/i);
    const initialHeader = (await getHeader(page).innerText()).trim();
    const initialTitleLine =
      initialHeader
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.length > 0) ?? '';

    const dalatBudget = await readOverviewBudgetValues(page);
    expect(dalatBudget.budget - dalatBudget.spent).toBe(dalatBudget.remaining);
    await assertTabularNums(page);

    await switchToNonActiveTrip(page);
    await switchToTab(page, TAB_SPECS[1].name);
    await switchToTab(page, TAB_SPECS[2].name);
    await switchToTab(page, TAB_SPECS[3].name);

    const switcher = await openTripSwitcher(page);
    const tripButtons = await getSwitcherTripButtons(switcher);
    let initialTripBtn: Locator | null = null;
    for (const btn of tripButtons) {
      const text = (await btn.innerText()).trim();
      if (initialTitleLine && text.includes(initialTitleLine)) {
        initialTripBtn = btn;
        break;
      }
    }
    if (!initialTripBtn && tripButtons.length === 2) {
      for (const btn of tripButtons) {
        const isCurrent = await btn.evaluate((el) => {
          const ariaCurrent = el.getAttribute('aria-current');
          const dataState = el.getAttribute('data-state');
          return (
            (ariaCurrent !== null && ariaCurrent !== 'false') ||
            el.getAttribute('aria-selected') === 'true' ||
            dataState === 'checked' ||
            dataState === 'active' ||
            /đang chọn|hiện tại/i.test(el.textContent ?? '')
          );
        });
        if (!isCurrent) {
          initialTripBtn = btn;
          break;
        }
      }
    }
    expect(initialTripBtn).not.toBeNull();
    await initialTripBtn!.click();
    await expect
      .poll(async () => (await getHeader(page).innerText()).trim())
      .toBe(initialHeader);
    await expect(getHeader(page)).toContainText(/đà lạt/i);

    await openQuickExpenseSheet(page);
    await dismissDialog(page, 'close');
    expect(await isTabActive(getNavTab(page, TAB_SPECS[3].name))).toBe(true);

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });
});
