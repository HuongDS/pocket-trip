"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Input } from "@/components/ui/input";
import type { NewTripInput, UpdateTripInput } from "@/lib/store";
import type { Trip } from "@/types/pockettrip";

export interface NewTripSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTrip?: Trip | null;
  canDelete?: boolean;
  onCreateTrip?: (input: NewTripInput) => void;
  onUpdateTrip?: (tripId: string, updates: UpdateTripInput) => void;
  onDeleteTrip?: (tripId: string) => void;
}

function parseNumericInput(raw: string): number {
  const cleaned = raw.replace(/[^\d-]/g, "");
  const parsed = Number.parseInt(cleaned, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
}

function NewTripForm({
  onOpenChange,
  editingTrip,
  canDelete,
  onCreateTrip,
  onUpdateTrip,
  onDeleteTrip,
}: Omit<NewTripSheetProps, "open">) {
  const [title, setTitle] = React.useState(editingTrip?.title ?? "");
  const [destination, setDestination] = React.useState(
    editingTrip?.destination ?? ""
  );
  const [startDate, setStartDate] = React.useState(
    editingTrip?.startDate ?? "2026-12-24"
  );
  const [endDate, setEndDate] = React.useState(
    editingTrip?.endDate ?? "2026-12-27"
  );
  const [budget, setBudget] = React.useState(
    editingTrip ? String(editingTrip.totalBudget) : ""
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedDestination = destination.trim() || "Đà Lạt, Lâm Đồng";
    if (!trimmedTitle) {
      toast.info("Vui lòng nhập tên chuyến đi.");
      return;
    }

    const totalBudget = parseNumericInput(budget);
    const safeStart = startDate || "2026-12-24";
    const safeEnd = endDate && endDate >= safeStart ? endDate : safeStart;

    if (editingTrip && onUpdateTrip) {
      onUpdateTrip(editingTrip.id, {
        title: trimmedTitle,
        destination: trimmedDestination,
        startDate: safeStart,
        endDate: safeEnd,
        totalBudget,
      });
      toast.success("Đã cập nhật thông tin chuyến đi.");
    } else if (onCreateTrip) {
      onCreateTrip({
        title: trimmedTitle,
        destination: trimmedDestination,
        startDate: safeStart,
        endDate: safeEnd,
        totalBudget,
        baseCurrency: "VND",
        localCurrency: "VND",
        exchangeRate: 1,
      });
      toast.success(`Đã tạo chuyến đi "${trimmedTitle}".`);
    }
    onOpenChange(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5 pb-2">
      <div className="space-y-1.5">
        <label
          htmlFor="new-trip-title"
          className="block text-xs font-semibold text-foreground"
        >
          Tên chuyến đi
        </label>
        <Input
          id="new-trip-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ví dụ: Đà Lạt Mùa Hoa Dã Quỳ"
          className="touch-target min-h-[44px] bg-background text-foreground"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="new-trip-destination"
          className="block text-xs font-semibold text-foreground"
        >
          Điểm đến
        </label>
        <Input
          id="new-trip-destination"
          type="text"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          placeholder="Ví dụ: Đà Lạt, Lâm Đồng"
          className="touch-target min-h-[44px] bg-background text-foreground"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1.5">
          <label
            htmlFor="new-trip-start"
            className="block text-xs font-semibold text-foreground"
          >
            Ngày đi
          </label>
          <Input
            id="new-trip-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="touch-target min-h-[44px] bg-background text-foreground tabular-nums"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="new-trip-end"
            className="block text-xs font-semibold text-foreground"
          >
            Ngày về
          </label>
          <Input
            id="new-trip-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="touch-target min-h-[44px] bg-background text-foreground tabular-nums"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="new-trip-budget"
            className="block text-xs font-semibold text-foreground"
          >
            Ngân sách dự kiến (VND)
          </label>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-semibold text-foreground tabular-nums">
            Đơn vị: VND (₫)
          </span>
        </div>
        <Input
          id="new-trip-budget"
          type="text"
          inputMode="numeric"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          placeholder="5000000"
          className="touch-target min-h-[44px] bg-background text-foreground tabular-nums"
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
          {editingTrip ? "Cập nhật" : "Lưu chuyến đi"}
        </button>
      </div>

      {editingTrip && canDelete && onDeleteTrip ? (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => {
              onDeleteTrip(editingTrip.id);
              toast.success("Đã xóa chuyến đi.");
              onOpenChange(false);
            }}
            className="touch-target inline-flex min-h-[44px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Trash2 className="size-4 shrink-0" aria-hidden="true" />
            <span>Xóa chuyến đi này</span>
          </button>
        </div>
      ) : null}
    </form>
  );
}

export function NewTripSheet({
  open,
  onOpenChange,
  editingTrip = null,
  canDelete = false,
  onCreateTrip,
  onUpdateTrip,
  onDeleteTrip,
}: NewTripSheetProps) {
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editingTrip ? "Chỉnh sửa chuyến đi" : "Tạo chuyến đi mới"}
      description="Thiết lập chuyến đi & ngân sách mặc định bằng VND (₫)"
    >
      <NewTripForm
        key={`${open ? "open" : "closed"}-${editingTrip?.id ?? "new"}`}
        onOpenChange={onOpenChange}
        editingTrip={editingTrip}
        canDelete={canDelete}
        onCreateTrip={onCreateTrip}
        onUpdateTrip={onUpdateTrip}
        onDeleteTrip={onDeleteTrip}
      />
    </BottomSheet>
  );
}
