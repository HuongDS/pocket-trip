import { describe, expect, it } from "vitest";
import {
  formatDateRangeVN,
  formatDateVN,
  formatTime24h,
  formatVND,
} from "@/lib/format";

describe("lib/format.ts", () => {
  describe("formatVND", () => {
    it("formats zero and negative zero cleanly", () => {
      expect(formatVND(0)).toBe("0 ₫");
      expect(formatVND(-0)).toBe("0 ₫");
      expect(formatVND(-0.4)).toBe("0 ₫");
    });

    it("formats positive VND amounts with dot grouping and ASCII space", () => {
      expect(formatVND(500)).toBe("500 ₫");
      expect(formatVND(1_000)).toBe("1.000 ₫");
      expect(formatVND(1_250_000)).toBe("1.250.000 ₫");
      expect(formatVND(1_000_000_000)).toBe("1.000.000.000 ₫");

      const formatted = formatVND(1_250_000);
      expect(formatted.includes("\u00a0")).toBe(false);
      expect(formatted.includes(" ₫")).toBe(true);
    });

    it("formats negative amounts with leading minus sign", () => {
      expect(formatVND(-500)).toBe("-500 ₫");
      expect(formatVND(-250_000)).toBe("-250.000 ₫");
    });

    it("rounds floating-point amounts consistently", () => {
      expect(formatVND(1_250_000.4)).toBe("1.250.000 ₫");
      expect(formatVND(1_250_000.6)).toBe("1.250.001 ₫");
      expect(formatVND(-250_000.6)).toBe("-250.001 ₫");
    });

    it("falls back to 0 ₫ for non-finite or corrupt inputs", () => {
      expect(formatVND(Number.NaN)).toBe("0 ₫");
      expect(formatVND(Number.POSITIVE_INFINITY)).toBe("0 ₫");
      expect(formatVND(Number.NEGATIVE_INFINITY)).toBe("0 ₫");
      expect(formatVND(undefined as unknown as number)).toBe("0 ₫");
    });
  });

  describe("formatDateVN", () => {
    it("formats valid YYYY-MM-DD strings without UTC timezone drift", () => {
      expect(formatDateVN("2026-12-10")).toBe("10/12/2026");
      expect(formatDateVN("2026-01-01")).toBe("01/01/2026");
      expect(formatDateVN("2026-12-31")).toBe("31/12/2026");
    });

    it("handles leap year and rejects non-leap Feb 29", () => {
      expect(formatDateVN("2024-02-29")).toBe("29/02/2024");
      expect(formatDateVN("2026-02-29")).toBe("--/--/----");
    });

    it("rejects impossible calendar dates", () => {
      expect(formatDateVN("2026-02-30")).toBe("--/--/----");
      expect(formatDateVN("2026-04-31")).toBe("--/--/----");
      expect(formatDateVN("2026-13-01")).toBe("--/--/----");
      expect(formatDateVN("2026-00-10")).toBe("--/--/----");
      expect(formatDateVN("2026-01-00")).toBe("--/--/----");
    });

    it("rejects malformed strings and supports ISO-8601 datetime prefixes", () => {
      expect(formatDateVN("")).toBe("--/--/----");
      expect(formatDateVN("invalid")).toBe("--/--/----");
      expect(formatDateVN("2026/12/10")).toBe("--/--/----");
      expect(formatDateVN("2026-1-5")).toBe("--/--/----");
      expect(formatDateVN("2026-12-10abc")).toBe("--/--/----");
      expect(formatDateVN(null as unknown as string)).toBe("--/--/----");
      expect(formatDateVN("2026-12-10T00:00:00.000Z")).toBe("10/12/2026");
    });
  });

  describe("formatDateRangeVN", () => {
    it("formats same-day, same-year, and cross-year ranges", () => {
      expect(formatDateRangeVN("2026-12-10", "2026-12-10")).toBe("10/12/2026");
      expect(formatDateRangeVN("2026-12-10", "2026-12-13")).toBe(
        "10/12 – 13/12/2026"
      );
      expect(formatDateRangeVN("2026-11-28", "2026-12-02")).toBe(
        "28/11 – 02/12/2026"
      );
      expect(formatDateRangeVN("2026-12-30", "2027-01-02")).toBe(
        "30/12/2026 – 02/01/2027"
      );
    });

    it("falls back to --/--/---- if either date is invalid", () => {
      expect(formatDateRangeVN("invalid", "2026-12-13")).toBe("--/--/----");
      expect(formatDateRangeVN("2026-12-10", "2026-02-30")).toBe("--/--/----");
      expect(formatDateRangeVN("", "")).toBe("--/--/----");
    });
  });

  describe("formatTime24h", () => {
    it("returns valid HH:mm times including trimmed input", () => {
      expect(formatTime24h("00:00")).toBe("00:00");
      expect(formatTime24h("05:30")).toBe("05:30");
      expect(formatTime24h("14:05")).toBe("14:05");
      expect(formatTime24h("23:59")).toBe("23:59");
      expect(formatTime24h(" 09:15 ")).toBe("09:15");
    });

    it("returns --:-- for out-of-range or malformed time strings", () => {
      expect(formatTime24h("24:00")).toBe("--:--");
      expect(formatTime24h("25:99")).toBe("--:--");
      expect(formatTime24h("12:60")).toBe("--:--");
      expect(formatTime24h("5:30")).toBe("--:--");
      expect(formatTime24h("05:30:00")).toBe("--:--");
      expect(formatTime24h("")).toBe("--:--");
      expect(formatTime24h("abc")).toBe("--:--");
      expect(formatTime24h(undefined as unknown as string)).toBe("--:--");
    });
  });
});
