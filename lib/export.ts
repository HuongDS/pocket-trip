import type {
  ExpenseCategory,
  ExpenseItem,
  ItineraryItem,
  PlaceItem,
  PocketTripStoreData,
  Trip,
  TripMember,
} from "@/types/pockettrip";

const EXPENSE_CATEGORY_NAMES: Record<ExpenseCategory, string> = {
  food: "Ăn uống",
  hotel: "Khách sạn",
  transport: "Di chuyển",
  ticket: "Vé / Tham quan",
  shopping: "Mua sắm",
  other: "Khác",
};

function escapeCsvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function exportStoreToJSON(store: PocketTripStoreData): string {
  return JSON.stringify(store, null, 2);
}

export function exportTripExpensesToCSV(
  trip: Pick<Trip, "title" | "destination">,
  expenses: readonly ExpenseItem[],
  members: readonly TripMember[] = []
): string {
  const memberMap = new Map<string, string>(
    members.map((m) => [m.id, `${m.name} (${m.phone})`])
  );
  const headers = [
    "Chuyến đi",
    "Điểm đến",
    "Ngày",
    "Danh mục",
    "Số tiền (VND)",
    "Người chi",
    "Ghi chú",
  ];
  const rows = expenses.map((exp) => [
    trip.title,
    trip.destination,
    exp.date,
    EXPENSE_CATEGORY_NAMES[exp.category] ?? exp.category,
    exp.amountInBase,
    exp.paidByMemberId
      ? memberMap.get(exp.paidByMemberId) ?? "Thành viên nhóm"
      : members[0]
        ? `${members[0].name} (${members[0].phone})`
        : "Bạn (Trưởng nhóm)",
    exp.note ?? "",
  ]);

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];

  return `\uFEFF${lines.join("\r\n")}`;
}

export function exportTripItineraryToCSV(
  trip: Pick<Trip, "title" | "destination">,
  itinerary: readonly ItineraryItem[],
  places: readonly PlaceItem[]
): string {
  const placeMap = new Map<string, string>(
    places.map((p) => [p.id, p.name])
  );
  const headers = [
    "Chuyến đi",
    "Ngày thứ",
    "Ngày",
    "Giờ bắt đầu",
    "Hoạt động",
    "Địa điểm liên kết",
    "Trạng thái",
    "Ghi chú",
  ];
  const rows = itinerary.map((item) => [
    trip.title,
    `Ngày ${item.dayNumber}`,
    item.date,
    item.startTime,
    item.title,
    item.placeId ? placeMap.get(item.placeId) ?? "" : "",
    item.isDone ? "Đã hoàn thành" : "Chưa hoàn thành",
    item.notes ?? "",
  ]);

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];

  return `\uFEFF${lines.join("\r\n")}`;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
