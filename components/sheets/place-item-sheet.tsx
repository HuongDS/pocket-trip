"use client";

import * as React from "react";
import { CalendarDays, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Input } from "@/components/ui/input";
import { formatDateVN } from "@/lib/format";
import type {
  NewPlaceInput,
  TripDayOption,
  UpdatePlaceInput,
} from "@/lib/store";
import { cn } from "@/lib/utils";
import type {
  PlaceCategory,
  PlaceItem,
  PlaceStatus,
  TripMember,
} from "@/types/pockettrip";

export interface PlaceItemSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingPlace?: PlaceItem | null;
  tripDays?: readonly TripDayOption[];
  members?: readonly TripMember[];
  defaultPayerId?: string;
  onAdd: (input: NewPlaceInput) => void;
  onUpdate: (id: string, updates: UpdatePlaceInput) => void;
  onDelete: (id: string) => void;
}

const PLACE_CATEGORIES: ReadonlyArray<{ key: PlaceCategory; label: string }> = [
  { key: "hotel", label: "Khách sạn" },
  { key: "food", label: "Quán ăn" },
  { key: "cafe", label: "Cà phê" },
  { key: "spot", label: "Tham quan" },
];

const PLACE_STATUSES: ReadonlyArray<{ key: PlaceStatus; label: string }> = [
  { key: "planned", label: "Dự phòng" },
  { key: "booked", label: "Đã đặt" },
  { key: "visited", label: "Đã ghé" },
];

function parseOptionalCost(raw: string): number | undefined {
  const cleaned = raw.replace(/[^\d]/g, "");
  if (!cleaned) return undefined;
  const val = Number.parseInt(cleaned, 10);
  return Number.isFinite(val) && val >= 0 ? val : undefined;
}

function PlaceItemForm({
  onOpenChange,
  editingPlace,
  tripDays = [],
  members = [],
  defaultPayerId = "",
  onAdd,
  onUpdate,
  onDelete,
}: Omit<PlaceItemSheetProps, "open">) {
  const initialPayerId =
    (editingPlace?.paidByMemberId &&
    members.some((m) => m.id === editingPlace.paidByMemberId)
      ? editingPlace.paidByMemberId
      : defaultPayerId) ||
    members[0]?.id ||
    "";

  const [name, setName] = React.useState(editingPlace?.name ?? "");
  const [category, setCategory] = React.useState<PlaceCategory>(
    editingPlace?.category ?? "food"
  );
  const [status, setStatus] = React.useState<PlaceStatus>(
    editingPlace?.status ?? "planned"
  );
  const [dayNumber, setDayNumber] = React.useState<number | null>(
    editingPlace?.dayNumber ?? null
  );
  const [estimatedCost, setEstimatedCost] = React.useState(
    editingPlace?.estimatedCost !== undefined
      ? String(editingPlace.estimatedCost)
      : ""
  );
  const [paidByMemberId, setPaidByMemberId] =
    React.useState<string>(initialPayerId);
  const [bookingCode, setBookingCode] = React.useState(
    editingPlace?.bookingCode ?? ""
  );
  const [mapsUrl, setMapsUrl] = React.useState(editingPlace?.mapsUrl ?? "");
  const [notes, setNotes] = React.useState(editingPlace?.notes ?? "");

  const isPaidStatus = status === "booked" || status === "visited";

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.info("Vui lòng nhập tên địa điểm.");
      return;
    }

    const cost = parseOptionalCost(estimatedCost);
    const resolvedPayerId = isPaidStatus
      ? paidByMemberId || defaultPayerId || members[0]?.id || undefined
      : undefined;

    if (editingPlace) {
      onUpdate(editingPlace.id, {
        name: trimmedName,
        category,
        status,
        dayNumber,
        estimatedCost: cost ?? -1,
        paidByMemberId: resolvedPayerId ?? "",
        bookingCode: bookingCode.trim(),
        mapsUrl: mapsUrl.trim(),
        notes: notes.trim(),
      });
      toast.success(
        dayNumber
          ? `Đã cập nhật địa điểm và đồng bộ vào Lịch trình Ngày ${dayNumber}.`
          : isPaidStatus && cost && cost > 0
            ? "Đã cập nhật địa điểm và đồng bộ sang Sổ chi tiêu."
            : "Đã cập nhật thông tin địa điểm."
      );
    } else {
      onAdd({
        name: trimmedName,
        category,
        status,
        ...(dayNumber !== null ? { dayNumber } : {}),
        estimatedCost: cost,
        paidByMemberId: resolvedPayerId,
        bookingCode: bookingCode.trim() || undefined,
        mapsUrl: mapsUrl.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success(
        dayNumber
          ? `Đã lưu địa điểm và thêm vào Lịch trình Ngày ${dayNumber}.`
          : isPaidStatus && cost && cost > 0
            ? "Đã lưu địa điểm và tự động ghi vào Sổ chi tiêu."
            : "Đã lưu địa điểm mới."
      );
    }
    onOpenChange(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5 pb-2">
      <div className="space-y-1.5">
        <label
          htmlFor="place-name"
          className="block text-xs font-semibold text-foreground"
        >
          Tên địa điểm
        </label>
        <Input
          id="place-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ví dụ: Tiệm Cà Phê Túi Mơ To"
          className="touch-target min-h-[44px] bg-background text-foreground"
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-foreground">Phân loại</p>
        <div className="grid grid-cols-2 gap-2">
          {PLACE_CATEGORIES.map((item) => {
            const active = category === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setCategory(item.key)}
                className={cn(
                  "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary bg-accent text-accent-foreground"
                    : "border-border bg-card text-foreground hover:bg-secondary"
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <CalendarDays
            className="size-3.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span>Ngày đi trong lịch trình</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setDayNumber(null)}
            className={cn(
              "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              dayNumber === null
                ? "border-primary bg-accent text-accent-foreground"
                : "border-border bg-card text-foreground hover:bg-secondary"
            )}
          >
            Chưa xếp ngày
          </button>
          {tripDays.map((day) => {
            const active = dayNumber === day.dayNumber;
            const shortDate = formatDateVN(day.date);
            const dateSuffix =
              shortDate !== "--/--/----" ? ` (${shortDate.slice(0, 5)})` : "";
            return (
              <button
                key={day.dayNumber}
                type="button"
                onClick={() => setDayNumber(day.dayNumber)}
                className={cn(
                  "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  active
                    ? "border-primary bg-accent text-accent-foreground"
                    : "border-border bg-card text-foreground hover:bg-secondary"
                )}
              >
                Ngày {day.dayNumber}
                {dateSuffix}
              </button>
            );
          })}
        </div>
        {dayNumber !== null ? (
          <p className="text-[11px] text-muted-foreground">
            Địa điểm sẽ tự động hiển thị trong tab{" "}
            <strong className="text-foreground">
              Lịch trình · Ngày {dayNumber}
            </strong>
            .
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-foreground">Trạng thái</p>
        <div className="grid grid-cols-3 gap-2">
          {PLACE_STATUSES.map((item) => {
            const active = status === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setStatus(item.key)}
                className={cn(
                  "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary bg-accent text-accent-foreground"
                    : "border-border bg-card text-foreground hover:bg-secondary"
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1.5">
          <label
            htmlFor="place-cost"
            className="block text-xs font-semibold text-foreground"
          >
            {isPaidStatus ? "Số tiền đã chi (VND)" : "Chi phí dự kiến (VND)"}
          </label>
          <Input
            id="place-cost"
            type="text"
            inputMode="numeric"
            value={estimatedCost}
            onChange={(e) => setEstimatedCost(e.target.value)}
            placeholder="200000"
            className="touch-target min-h-[44px] bg-background text-foreground tabular-nums"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="place-booking-code"
            className="block text-xs font-semibold text-foreground"
          >
            Mã đặt chỗ
          </label>
          <Input
            id="place-booking-code"
            type="text"
            value={bookingCode}
            onChange={(e) => setBookingCode(e.target.value)}
            placeholder="DL-HT-204"
            className="touch-target min-h-[44px] bg-background text-foreground tabular-nums"
          />
        </div>
      </div>

      {isPaidStatus ? (
        <div className="space-y-1.5 rounded-xl border border-primary/30 bg-accent/60 p-3">
          <label
            htmlFor="place-payer"
            className="block text-xs font-semibold text-foreground"
          >
            Người đã chi tiền ở địa điểm này
          </label>
          <select
            id="place-payer"
            value={paidByMemberId}
            onChange={(e) => setPaidByMemberId(e.target.value)}
            className="touch-target flex min-h-[44px] w-full rounded-xl border border-input bg-background px-3 py-2 text-sm font-medium text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
          >
            {members.length === 0 ? (
              <option value="">Chưa có thành viên</option>
            ) : (
              members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} ({member.phone})
                </option>
              ))
            )}
          </select>
          <p className="text-[11px] text-muted-foreground">
            Khoản chi tại địa điểm &quot;{status === "booked" ? "Đã đặt" : "Đã ghé"}&quot; sẽ tự động được cập nhật sang phần Sổ chi tiêu.
          </p>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="place-maps-url"
          className="block text-xs font-semibold text-foreground"
        >
          Link Google Maps (để trống sẽ tự tìm theo tên)
        </label>
        <Input
          id="place-maps-url"
          type="url"
          value={mapsUrl}
          onChange={(e) => setMapsUrl(e.target.value)}
          placeholder="https://maps.google.com/..."
          className="touch-target min-h-[44px] bg-background text-foreground"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="place-notes"
          className="block text-xs font-semibold text-foreground"
        >
          Ghi chú
        </label>
        <Input
          id="place-notes"
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ví dụ: Nên đi trước 18:00"
          className="touch-target min-h-[44px] bg-background text-foreground"
        />
      </div>

      <div className="flex items-center gap-2.5 pt-2">
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="touch-target inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center rounded-xl border border-border bg-secondary px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="touch-target inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
        >
          {editingPlace ? "Cập nhật" : "Lưu địa điểm"}
        </button>
      </div>

      {editingPlace ? (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => {
              onDelete(editingPlace.id);
              toast.success("Đã xóa địa điểm.");
              onOpenChange(false);
            }}
            className="touch-target inline-flex min-h-[44px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Trash2 className="size-4 shrink-0" aria-hidden="true" />
            <span>Xóa địa điểm này</span>
          </button>
        </div>
      ) : null}
    </form>
  );
}

export function PlaceItemSheet({
  open,
  onOpenChange,
  editingPlace = null,
  tripDays = [],
  members = [],
  defaultPayerId = "",
  onAdd,
  onUpdate,
  onDelete,
}: PlaceItemSheetProps) {
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editingPlace ? "Chỉnh sửa địa điểm" : "Thêm địa điểm mới"}
      description="Lưu khách sạn, quán ăn, cà phê & điểm tham quan kèm ngày đi và chỉ đường"
    >
      <PlaceItemForm
        key={`${open ? "open" : "closed"}-${editingPlace?.id ?? "new"}-${defaultPayerId}`}
        onOpenChange={onOpenChange}
        editingPlace={editingPlace}
        tripDays={tripDays}
        members={members}
        defaultPayerId={defaultPayerId}
        onAdd={onAdd}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    </BottomSheet>
  );
}
