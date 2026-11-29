"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Input } from "@/components/ui/input";
import type {
  NewItineraryInput,
  TripDayOption,
  UpdateItineraryInput,
} from "@/lib/store";
import { cn } from "@/lib/utils";
import type { ItineraryItem, PlaceItem } from "@/types/pockettrip";

export interface ItineraryItemSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem?: ItineraryItem | null;
  defaultDayNumber: number;
  tripDays: readonly TripDayOption[];
  places: readonly PlaceItem[];
  onAdd: (input: NewItineraryInput) => void;
  onUpdate: (id: string, updates: UpdateItineraryInput) => void;
  onDelete: (id: string) => void;
}

function ItineraryItemForm({
  onOpenChange,
  editingItem,
  defaultDayNumber,
  tripDays,
  places,
  onAdd,
  onUpdate,
  onDelete,
}: Omit<ItineraryItemSheetProps, "open">) {
  const [dayNumber, setDayNumber] = React.useState(
    editingItem?.dayNumber ?? (defaultDayNumber || 1)
  );
  const [startTime, setStartTime] = React.useState(
    editingItem?.startTime || "08:30"
  );
  const [title, setTitle] = React.useState(editingItem?.title ?? "");
  const [placeId, setPlaceId] = React.useState(editingItem?.placeId ?? "");
  const [notes, setNotes] = React.useState(editingItem?.notes ?? "");

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      toast.info("Vui lòng nhập tên hoạt động.");
      return;
    }

    const dayInfo =
      tripDays.find((d) => d.dayNumber === dayNumber) ?? tripDays[0];
    const date = dayInfo?.date ?? "2026-12-10";

    if (editingItem) {
      onUpdate(editingItem.id, {
        dayNumber,
        date,
        startTime: startTime || "08:00",
        title: trimmedTitle,
        placeId: placeId || "",
        notes: notes.trim(),
      });
      toast.success("Đã cập nhật hoạt động trong lịch trình.");
    } else {
      onAdd({
        dayNumber,
        date,
        startTime: startTime || "08:00",
        title: trimmedTitle,
        placeId: placeId || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success("Đã thêm hoạt động vào lịch trình.");
    }
    onOpenChange(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5 pb-2">
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-foreground">Chọn ngày</p>
        <div className="flex flex-wrap gap-1.5">
          {tripDays.map((day) => {
            const isSelected = day.dayNumber === dayNumber;
            return (
              <button
                key={day.dayNumber}
                type="button"
                onClick={() => setDayNumber(day.dayNumber)}
                className={cn(
                  "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected
                    ? "border-primary bg-accent text-accent-foreground"
                    : "border-border bg-card text-foreground hover:bg-secondary"
                )}
              >
                Ngày {day.dayNumber}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="space-y-1.5">
          <label
            htmlFor="itinerary-time"
            className="block text-xs font-semibold text-foreground"
          >
            Giờ (24h)
          </label>
          <Input
            id="itinerary-time"
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="touch-target min-h-[44px] bg-background text-foreground tabular-nums"
          />
        </div>
        <div className="col-span-2 space-y-1.5">
          <label
            htmlFor="itinerary-title"
            className="block text-xs font-semibold text-foreground"
          >
            Tên hoạt động
          </label>
          <Input
            id="itinerary-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Săn mây Đồi Chè Cầu Đất"
            className="touch-target min-h-[44px] bg-background text-foreground"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="itinerary-place"
          className="block text-xs font-semibold text-foreground"
        >
          Địa điểm liên kết (tùy chọn)
        </label>
        <select
          id="itinerary-place"
          value={placeId}
          onChange={(e) => setPlaceId(e.target.value)}
          className="touch-target flex min-h-[44px] w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">-- Không gắn địa điểm --</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="itinerary-notes"
          className="block text-xs font-semibold text-foreground"
        >
          Ghi chú (giờ check-in, mã đặt chỗ...)
        </label>
        <Input
          id="itinerary-notes"
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ví dụ: Mã đặt bàn DL-204, mang áo ấm"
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
          {editingItem ? "Cập nhật" : "Thêm hoạt động"}
        </button>
      </div>

      {editingItem ? (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => {
              onDelete(editingItem.id);
              toast.success("Đã xóa hoạt động khỏi lịch trình.");
              onOpenChange(false);
            }}
            className="touch-target inline-flex min-h-[44px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Trash2 className="size-4 shrink-0" aria-hidden="true" />
            <span>Xóa hoạt động này</span>
          </button>
        </div>
      ) : null}
    </form>
  );
}

export function ItineraryItemSheet({
  open,
  onOpenChange,
  editingItem = null,
  defaultDayNumber,
  tripDays,
  places,
  onAdd,
  onUpdate,
  onDelete,
}: ItineraryItemSheetProps) {
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editingItem ? "Chỉnh sửa hoạt động" : "Thêm hoạt động mới"}
      description="Quản lý mốc thời gian, địa điểm liên kết & ghi chú"
    >
      <ItineraryItemForm
        key={`${open ? "open" : "closed"}-${editingItem?.id ?? "new"}-${defaultDayNumber}`}
        onOpenChange={onOpenChange}
        editingItem={editingItem}
        defaultDayNumber={defaultDayNumber}
        tripDays={tripDays}
        places={places}
        onAdd={onAdd}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    </BottomSheet>
  );
}
