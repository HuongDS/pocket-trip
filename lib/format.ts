const VND_NUMBER_FORMATTER = new Intl.NumberFormat("vi-VN");

const ISO_DATE_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

const TIME_24H_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

interface ParsedCalendarDate {
  yyyy: string;
  mm: string;
  dd: string;
}

function parseCalendarDate(isoDate: string): ParsedCalendarDate | null {
  if (typeof isoDate !== "string") {
    return null;
  }
  const match = ISO_DATE_PATTERN.exec(isoDate.trim());
  if (!match) {
    return null;
  }

  const [, yyyy, mm, dd] = match;
  const year = Number(yyyy);
  const month = Number(mm);
  const day = Number(dd);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  utcDate.setUTCFullYear(year);

  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return { yyyy, mm, dd };
}

export function formatVND(amount: number): string {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    return "0 ₫";
  }
  const rounded = Math.round(amount);
  if (rounded === 0) {
    return "0 ₫";
  }
  const formatted = VND_NUMBER_FORMATTER.format(Math.abs(rounded));
  return rounded < 0 ? `-${formatted} ₫` : `${formatted} ₫`;
}

export function formatDateVN(isoDate: string): string {
  const parsed = parseCalendarDate(isoDate);
  if (!parsed) {
    return "--/--/----";
  }
  return `${parsed.dd}/${parsed.mm}/${parsed.yyyy}`;
}

export function formatDateRangeVN(startDate: string, endDate: string): string {
  const start = parseCalendarDate(startDate);
  const end = parseCalendarDate(endDate);
  if (!start || !end) {
    return "--/--/----";
  }

  if (
    start.yyyy === end.yyyy &&
    start.mm === end.mm &&
    start.dd === end.dd
  ) {
    return `${start.dd}/${start.mm}/${start.yyyy}`;
  }

  if (start.yyyy === end.yyyy) {
    return `${start.dd}/${start.mm} – ${end.dd}/${end.mm}/${end.yyyy}`;
  }

  return `${start.dd}/${start.mm}/${start.yyyy} – ${end.dd}/${end.mm}/${end.yyyy}`;
}

export function formatTime24h(time: string): string {
  if (typeof time !== "string") {
    return "--:--";
  }
  const match = TIME_24H_PATTERN.exec(time.trim());
  if (!match) {
    return "--:--";
  }
  return `${match[1]}:${match[2]}`;
}
